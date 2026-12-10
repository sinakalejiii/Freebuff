import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import path from 'node:path'
import fs from 'node:fs'
import * as XLSX from 'xlsx'
import { ROOT, all, camel, camelAll, get, getSettings, logAction, run, setSetting } from './db.js'
import { isSuper, requireAuth, requireRole, signToken } from './auth.js'
import {
  DEFAULT_ENDPOINTS,
  INVOICE_KIND,
  INVOICE_TYPE,
  MOADIAN_STATUS,
  buildInvoicePayload,
  buildTaxId,
  normalizeApi,
  normalizeConfig,
  publicConfig,
  submitInvoice,
  testConnection,
  validateConfig,
} from './moadian.js'

export const app = express()

// Production hardening
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1))
app.disable('x-powered-by')
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  hsts: process.env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
}))
app.use(compression())

const corsOrigins = (process.env.SINA_CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
app.use(cors({
  origin: corsOrigins.length ? corsOrigins : true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 86400,
}))

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.SINA_LOGIN_RATE_LIMIT || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'تعداد تلاش‌های ورود بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.' },
})
app.use('/api/auth/login', loginLimiter)

app.use(express.json({ limit: '4mb' }))

// Simple request logger (no extra dependency)
app.use((req, res, next) => {
  const start = Date.now()
  res.on('finish', () => {
    if (req.path.startsWith('/api')) {
      console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`)
    }
  })
  next()
})

const uid = (p) => `${p}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`
const today = () => new Date().toISOString().slice(0, 10)

/* --------------------------------- helpers -------------------------------- */

function scopedBusiness(req, requested) {
  if (isSuper(req.user)) return requested || null
  return req.user.business_id
}

function ownsBusiness(req, businessId) {
  return isSuper(req.user) || req.user.business_id === businessId
}

function publicUser(row) {
  const u = camel(row)
  delete u.passwordHash
  return u
}

/* ---------------------------------- auth ---------------------------------- */

app.post('/api/auth/login', (req, res) => {
  const identifier = String(req.body?.identifier ?? '').trim().toLowerCase()
  const password = String(req.body?.password ?? '')
  if (!identifier || !password) return res.status(400).json({ error: 'شماره موبایل/نام کاربری و رمز عبور را وارد کنید.' })

  const row = get('SELECT * FROM users WHERE lower(username) = ? OR mobile = ?', [identifier, identifier])
  if (!row) return res.status(401).json({ error: 'کاربری با این مشخصات یافت نشد.' })
  if (!bcrypt.compareSync(password, row.password_hash)) return res.status(401).json({ error: 'رمز عبور اشتباه است.' })
  if (!Number(row.active)) return res.status(403).json({ error: 'حساب کاربری شما غیرفعال است. با پشتیبانی تماس بگیرید.' })

  run('UPDATE users SET last_login = ? WHERE id = ?', [new Date().toISOString(), row.id])
  logAction(row, 'به سامانه وارد شد')

  const business = row.business_id ? get('SELECT * FROM businesses WHERE id = ?', [row.business_id]) : null
  res.json({ token: signToken(row), user: publicUser(row), business: camel(business) })
})

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) })
})

/* -------------------------------- bootstrap ------------------------------- */

app.get('/api/bootstrap', requireAuth, (req, res) => {
  const superAdmin = isSuper(req.user)
  const businessId = req.user.business_id

  const businesses = superAdmin ? camelAll(all('SELECT * FROM businesses ORDER BY created_at')) : camelAll(all('SELECT * FROM businesses WHERE id = ?', [businessId]))

  const users = superAdmin
    ? camelAll(all('SELECT * FROM users ORDER BY last_login DESC'))
    : req.user.role === 'admin'
      ? camelAll(all('SELECT * FROM users WHERE business_id = ? ORDER BY last_login DESC', [businessId]))
      : camelAll(all('SELECT * FROM users WHERE id = ?', [req.user.id]))

  const scoped = (table) =>
    superAdmin
      ? camelAll(all(`SELECT * FROM ${table} ORDER BY created_at DESC`))
      : camelAll(all(`SELECT * FROM ${table} WHERE business_id = ? ORDER BY created_at DESC`, [businessId]))

  const invoices = scoped('invoices')
  const items = superAdmin
    ? camelAll(all('SELECT * FROM invoice_items'))
    : camelAll(
        all(
          `SELECT ii.* FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE i.business_id = ?`,
          [businessId],
        ),
      )

  const itemsByInvoice = {}
  for (const it of items) {
    ;(itemsByInvoice[it.invoiceId] ||= []).push(it)
  }
  for (const inv of invoices) inv.items = itemsByInvoice[inv.id] ?? []

  res.json({
    user: publicUser(req.user),
    businesses,
    users: users.map(publicUser),
    accounts: scoped('accounts'),
    contacts: scoped('contacts'),
    categories: scoped('categories'),
    products: scoped('products'),
    invoices,
    payments: scoped('payments'),
    checks: scoped('checks'),
    installments: scoped('installments'),
    taxInvoices: superAdmin
      ? camelAll(all('SELECT * FROM tax_invoices ORDER BY created_at DESC'))
      : req.user.role === 'admin'
        ? camelAll(all('SELECT * FROM tax_invoices WHERE business_id = ? ORDER BY created_at DESC', [businessId]))
        : camelAll(all('SELECT * FROM tax_invoices WHERE business_id = ? AND user_id = ? ORDER BY created_at DESC', [businessId, req.user.id])),
    logs: superAdmin
      ? camelAll(all('SELECT * FROM logs ORDER BY at DESC LIMIT 200'))
      : camelAll(all(`SELECT * FROM logs WHERE user_id IN (SELECT id FROM users WHERE business_id = ?) OR user_id = ? ORDER BY at DESC LIMIT 200`, [businessId, req.user.id])),
    settings: getSettings(),
  })
})

/* ------------------------------- users (admin) ----------------------------- */

app.get('/api/users', requireAuth, (req, res) => {
  const rows = isSuper(req.user)
    ? all('SELECT * FROM users ORDER BY created_at DESC')
    : all('SELECT * FROM users WHERE business_id = ?', [req.user.business_id])
  res.json(rows.map(publicUser))
})

app.post('/api/users', requireAuth, requireRole('admin'), (req, res) => {
  const body = req.body ?? {}
  const role = String(body.role ?? 'seller')
  if (!isSuper(req.user) && role === 'superadmin') return res.status(403).json({ error: 'ساخت ادمین کل مجاز نیست.' })
  const businessId = isSuper(req.user) ? body.businessId || null : req.user.business_id
  if (!isSuper(req.user) && businessId !== req.user.business_id) return res.status(403).json({ error: 'دسترسی ندارد.' })

  if (!body.name || !body.mobile || !body.username || !body.password) {
    return res.status(400).json({ error: 'نام، موبایل، نام کاربری و رمز عبور الزامی است.' })
  }
  if (body.password.length < 6) return res.status(400).json({ error: 'رمز عبور باید حداقل ۶ کاراکتر باشد.' })
  if (get('SELECT id FROM users WHERE lower(username) = lower(?)', [body.username])) {
    return res.status(400).json({ error: 'این نام کاربری قبلاً ثبت شده است.' })
  }
  if (get('SELECT id FROM users WHERE mobile = ?', [body.mobile])) {
    return res.status(400).json({ error: 'این شماره موبایل قبلاً ثبت شده است.' })
  }

  const id = uid('usr')
  run(
    `INSERT INTO users(id,name,mobile,username,password_hash,role,business_id,active,note,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      body.name,
      body.mobile,
      body.username,
      bcrypt.hashSync(body.password, 10),
      role,
      role === 'superadmin' ? null : businessId,
      body.active === false ? 0 : 1,
      body.note ?? '',
      today(),
    ],
  )
  logAction(req.user, `کاربر ${body.name} را ایجاد کرد`)
  res.status(201).json(publicUser(get('SELECT * FROM users WHERE id = ?', [id])))
})

app.put('/api/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const row = get('SELECT * FROM users WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کاربر یافت نشد.' })
  if (!isSuper(req.user) && (row.business_id !== req.user.business_id || row.role === 'superadmin')) {
    return res.status(403).json({ error: 'دسترسی به این کاربر مجاز نیست.' })
  }
  const body = req.body ?? {}
  const role = body.role ?? row.role
  if (!isSuper(req.user) && role === 'superadmin') return res.status(403).json({ error: 'ساخت ادمین کل مجاز نیست.' })
  if (role !== 'superadmin' && body.businessId === '') return res.status(400).json({ error: 'کسب‌وکار را انتخاب کنید.' })

  const businessId = role === 'superadmin' ? null : isSuper(req.user) ? body.businessId ?? row.business_id : req.user.business_id
  const passwordHash = body.password ? bcrypt.hashSync(body.password, 10) : row.password_hash
  const active = row.id === req.user.id ? 1 : body.active === false ? 0 : 1

  run(
    `UPDATE users SET name=?, mobile=?, username=?, password_hash=?, role=?, business_id=?, active=?, note=? WHERE id=?`,
    [body.name ?? row.name, body.mobile ?? row.mobile, body.username ?? row.username, passwordHash, role, businessId, active, body.note ?? row.note, row.id],
  )
  logAction(req.user, `کاربر ${body.name ?? row.name} را ویرایش کرد`)
  res.json(publicUser(get('SELECT * FROM users WHERE id = ?', [row.id])))
})

app.patch('/api/users/:id/active', requireAuth, requireRole('admin'), (req, res) => {
  const row = get('SELECT * FROM users WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کاربر یافت نشد.' })
  if (row.id === req.user.id) return res.status(400).json({ error: 'وضعیت حساب خودتان را نمی‌توانید تغییر دهید.' })
  if (!isSuper(req.user) && (row.business_id !== req.user.business_id || row.role === 'superadmin')) {
    return res.status(403).json({ error: 'دسترسی ندارد.' })
  }
  const active = Number(row.active) ? 0 : 1
  run('UPDATE users SET active = ? WHERE id = ?', [active, row.id])
  logAction(req.user, `کاربر ${row.name} را ${active ? 'فعال' : 'غیرفعال'} کرد`)
  res.json({ id: row.id, active })
})

app.delete('/api/users/:id', requireAuth, requireRole('admin'), (req, res) => {
  const row = get('SELECT * FROM users WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کاربر یافت نشد.' })
  if (row.id === req.user.id) return res.status(400).json({ error: 'حساب خودتان را نمی‌توانید حذف کنید.' })
  if (!isSuper(req.user) && (row.business_id !== req.user.business_id || row.role === 'superadmin')) {
    return res.status(403).json({ error: 'دسترسی ندارد.' })
  }
  run('DELETE FROM users WHERE id = ?', [row.id])
  logAction(req.user, `کاربر ${row.name} را حذف کرد`)
  res.json({ ok: true })
})

/* ------------------------------ businesses -------------------------------- */

app.post('/api/businesses', requireAuth, requireRole('admin'), (req, res) => {
  if (!isSuper(req.user)) return res.status(403).json({ error: 'فقط ادمین کل می‌تواند کسب‌وکار بسازد.' })
  const b = req.body ?? {}
  if (!b.name) return res.status(400).json({ error: 'نام کسب‌وکار الزامی است.' })
  const id = uid('biz')
  run(
    `INSERT INTO businesses(id,name,owner,phone,email,address,economic_code,plan,active,color,invoice_prefix,tax_rate,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      b.name,
      b.owner ?? '',
      b.phone ?? '',
      b.email ?? '',
      b.address ?? '',
      b.economicCode ?? '',
      b.plan ?? 'trial',
      b.active === false ? 0 : 1,
      b.color ?? '#4f46e5',
      b.invoicePrefix ?? 'INV',
      Number(b.taxRate ?? 9),
      today(),
    ],
  )
  logAction(req.user, `کسب‌وکار ${b.name} را ایجاد کرد`)
  res.status(201).json(camel(get('SELECT * FROM businesses WHERE id = ?', [id])))
})

app.put('/api/businesses/:id', requireAuth, (req, res) => {
  const row = get('SELECT * FROM businesses WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کسب‌وکار یافت نشد.' })
  const b = req.body ?? {}
  const isOwner = req.user.business_id === row.id && req.user.role === 'admin'
  if (!isSuper(req.user) && !isOwner) return res.status(403).json({ error: 'دسترسی ندارد.' })

  run(
    `UPDATE businesses SET name=?, owner=?, phone=?, email=?, address=?, economic_code=?, plan=?, active=?, color=?, invoice_prefix=?, tax_rate=?
     WHERE id=?`,
    [
      b.name ?? row.name,
      b.owner ?? row.owner,
      b.phone ?? row.phone,
      b.email ?? row.email,
      b.address ?? row.address,
      b.economicCode ?? row.economic_code,
      isSuper(req.user) ? b.plan ?? row.plan : row.plan,
      isSuper(req.user) ? (b.active === false ? 0 : 1) : row.active,
      b.color ?? row.color,
      b.invoicePrefix ?? row.invoice_prefix,
      Number(b.taxRate ?? row.tax_rate),
      row.id,
    ],
  )
  logAction(req.user, `اطلاعات کسب‌وکار ${b.name ?? row.name} را ویرایش کرد`)
  res.json(camel(get('SELECT * FROM businesses WHERE id = ?', [row.id])))
})

app.patch('/api/businesses/:id/active', requireAuth, (req, res) => {
  if (!isSuper(req.user)) return res.status(403).json({ error: 'فقط ادمین کل مجاز است.' })
  const row = get('SELECT id, active, name FROM businesses WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کسب‌وکار یافت نشد.' })
  const active = Number(row.active) ? 0 : 1
  run('UPDATE businesses SET active = ? WHERE id = ?', [active, row.id])
  logAction(req.user, `کسب‌وکار ${row.name} را ${active ? 'فعال' : 'غیرفعال'} کرد`)
  res.json({ id: row.id, active })
})

app.delete('/api/businesses/:id', requireAuth, (req, res) => {
  if (!isSuper(req.user)) return res.status(403).json({ error: 'فقط ادمین کل مجاز است.' })
  const row = get('SELECT * FROM businesses WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'کسب‌وکار یافت نشد.' })
  for (const t of ['invoice_items', 'invoices', 'payments', 'checks', 'installments', 'products', 'categories', 'contacts', 'accounts']) {
    if (t === 'invoice_items') {
      run('DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE business_id = ?)', [row.id])
    } else {
      run(`DELETE FROM ${t} WHERE business_id = ?`, [row.id])
    }
  }
  run('DELETE FROM users WHERE business_id = ?', [row.id])
  run('DELETE FROM businesses WHERE id = ?', [row.id])
  logAction(req.user, `کسب‌وکار ${row.name} را حذف کرد`)
  res.json({ ok: true })
})

/* --------------------------- generic resources ---------------------------- */

const RESOURCES = {
  accounts: {
    table: 'accounts',
    defaults: { name: '', type: 'bank', bank: '', number: '', balance: 0, active: 1, note: '' },
    write: ['admin', 'accountant'],
    label: 'حساب',
  },
  contacts: {
    table: 'contacts',
    defaults: { name: '', kind: 'person', role: 'customer', phone: '', email: '', address: '', tax_id: '', note: '' },
    write: ['admin', 'accountant', 'seller'],
    label: 'طرف حساب',
  },
  categories: {
    table: 'categories',
    defaults: { name: '', parent_id: null },
    write: ['admin', 'accountant'],
    label: 'دسته‌بندی',
  },
  products: {
    table: 'products',
    defaults: { category_id: null, name: '', sku: '', barcode: '', unit: 'عدد', price: 0, cost: 0, stock: 0, min_stock: 0, active: 1 },
    write: ['admin', 'accountant'],
    label: 'کالا',
  },
  payments: {
    table: 'payments',
    defaults: { type: 'receive', contact_id: null, account_id: null, amount: 0, date: '', method: 'transfer', invoice_id: null, note: '' },
    write: ['admin', 'accountant'],
    label: 'تراکنش مالی',
  },
  checks: {
    table: 'checks',
    defaults: { type: 'received', contact_id: null, account_id: null, bank: '', number: '', amount: 0, due_date: '', status: 'pending', note: '' },
    write: ['admin', 'accountant'],
    label: 'چک',
  },
  installments: {
    table: 'installments',
    defaults: { contact_id: null, title: '', total: 0, count: 1, paid_count: 0, start_date: '', status: 'active' },
    write: ['admin', 'accountant'],
    label: 'برنامه اقساط',
  },
}

function toSnake(key) {
  return key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())
}

function payloadValues(payload, defaults) {
  const out = {}
  for (const key of Object.keys(defaults)) {
    const camelKey = key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())
    const value = payload[camelKey] !== undefined ? payload[camelKey] : payload[key]
    out[key] = value === undefined || value === null ? defaults[key] : value
  }
  return out
}

for (const [name, cfg] of Object.entries(RESOURCES)) {
  const { table, defaults } = cfg

  app.get(`/api/${name}`, requireAuth, (req, res) => {
    const rows = isSuper(req.user)
      ? all(`SELECT * FROM ${table} ORDER BY created_at DESC`)
      : all(`SELECT * FROM ${table} WHERE business_id = ? ORDER BY created_at DESC`, [req.user.business_id])
    res.json(camelAll(rows))
  })

  app.post(`/api/${name}`, requireAuth, requireRole(...cfg.write), (req, res) => {
    const body = req.body ?? {}
    const businessId = isSuper(req.user) ? body.businessId || get('SELECT id FROM businesses ORDER BY created_at LIMIT 1')?.id : req.user.business_id
    if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })
    if (!isSuper(req.user) && businessId !== req.user.business_id) return res.status(403).json({ error: 'دسترسی ندارد.' })

    const values = payloadValues(body, defaults)
    if (['accounts', 'contacts', 'categories', 'products'].includes(name) && !String(values.name ?? '').trim()) {
      return res.status(400).json({ error: 'نام الزامی است.' })
    }
    if (name === 'installments' && !String(values.title ?? '').trim()) {
      return res.status(400).json({ error: 'عنوان الزامی است.' })
    }
    if (name === 'categories' && values.parent_id === '') values.parent_id = null
    values.id = uid(name.slice(0, 3))
    values.business_id = businessId
    values.created_at = new Date().toISOString()

    const cols = Object.keys(values)
    run(
      `INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(() => '?').join(',')})`,
      cols.map((c) => values[c]),
    )
    logAction(req.user, `${cfg.label} «${values.name ?? values.title}» را ایجاد کرد`)
    res.status(201).json(camel(get(`SELECT * FROM ${table} WHERE id = ?`, [values.id])))
  })

  app.put(`/api/${name}/:id`, requireAuth, requireRole(...cfg.write), (req, res) => {
    const row = get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id])
    if (!row) return res.status(404).json({ error: 'مورد یافت نشد.' })
    if (!ownsBusiness(req, row.business_id)) return res.status(403).json({ error: 'دسترسی ندارد.' })

    const values = payloadValues(req.body ?? {}, defaults)
    if (name === 'categories' && values.parent_id === '') values.parent_id = null
    if (name === 'categories' && values.parent_id === row.id) return res.status(400).json({ error: 'دسته نمی‌تواند والد خودش باشد.' })

    const cols = Object.keys(values)
    run(
      `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      [...cols.map((c) => values[c]), row.id],
    )
    logAction(req.user, `${cfg.label} «${values.name ?? values.title}» را ویرایش کرد`)
    res.json(camel(get(`SELECT * FROM ${table} WHERE id = ?`, [row.id])))
  })

  app.delete(`/api/${name}/:id`, requireAuth, requireRole(...cfg.write), (req, res) => {
    const row = get(`SELECT * FROM ${table} WHERE id = ?`, [req.params.id])
    if (!row) return res.status(404).json({ error: 'مورد یافت نشد.' })
    if (!ownsBusiness(req, row.business_id)) return res.status(403).json({ error: 'دسترسی ندارد.' })

    if (name === 'categories') {
      const children = get('SELECT COUNT(*) AS c FROM categories WHERE parent_id = ?', [row.id])
      if (Number(children.c) > 0) return res.status(400).json({ error: 'ابتدا زیرشاخه‌های این دسته را حذف یا جابه‌جا کنید.' })
      run('UPDATE products SET category_id = NULL WHERE category_id = ?', [row.id])
    }

    run(`DELETE FROM ${table} WHERE id = ?`, [row.id])
    logAction(req.user, `${cfg.label} «${row.name ?? row.title}» را حذف کرد`)
    res.json({ ok: true })
  })
}

/* --------------------------------- invoices ------------------------------- */

function invoiceWithItems(row) {
  if (!row) return row
  const inv = camel(row)
  inv.items = camelAll(all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid', [row.id]))
  return inv
}

function stockDelta(invoiceType, items, sign) {
  if (invoiceType !== 'sale' && invoiceType !== 'purchase') return
  const dir = invoiceType === 'sale' ? -1 : 1
  for (const item of items) {
    if (!item.product_id) continue
    run('UPDATE products SET stock = stock + ? WHERE id = ?', [dir * Number(item.qty || 0) * sign, item.product_id])
  }
}

function saveItems(invoiceId, items = []) {
  run('DELETE FROM invoice_items WHERE invoice_id = ?', [invoiceId])
  for (const it of items) {
    run('INSERT INTO invoice_items(id,invoice_id,product_id,name,qty,price,discount) VALUES(?,?,?,?,?,?,?)', [
      uid('itm'),
      invoiceId,
      it.productId || null,
      it.name || '',
      Number(it.qty || 1),
      Number(it.price || 0),
      Number(it.discount || 0),
    ])
  }
}

app.get('/api/invoices', requireAuth, (req, res) => {
  const rows = isSuper(req.user)
    ? all('SELECT * FROM invoices ORDER BY created_at DESC')
    : all('SELECT * FROM invoices WHERE business_id = ? ORDER BY created_at DESC', [req.user.business_id])
  res.json(rows.map(invoiceWithItems))
})

app.get('/api/invoices/:id', requireAuth, (req, res) => {
  const row = get('SELECT * FROM invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'فاکتور یافت نشد.' })
  res.json(invoiceWithItems(row))
})

app.post('/api/invoices', requireAuth, requireRole('admin', 'accountant', 'seller'), (req, res) => {
  const b = req.body ?? {}
  const businessId = scopedBusiness(req, b.businessId)
  if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })
  const business = get('SELECT * FROM businesses WHERE id = ?', [businessId])
  if (!business) return res.status(404).json({ error: 'کسب‌وکار یافت نشد.' })
  if (!b.contactId) return res.status(400).json({ error: 'طرف حساب را انتخاب کنید.' })
  if (!Array.isArray(b.items) || b.items.length === 0) return res.status(400).json({ error: 'حداقل یک ردیف کالا لازم است.' })

  let number = String(b.number ?? '').trim()
  if (!number) {
    const nums = all('SELECT number FROM invoices WHERE business_id = ?', [businessId]).map((r) => Number(String(r.number).replace(/\D/g, '')) || 0)
    number = `${business.invoice_prefix || 'INV'}-${(nums.length ? Math.max(...nums) : 1000) + 1}`
  }

  const id = uid('inv')
  run(
    `INSERT INTO invoices(id,business_id,number,type,contact_id,date,due_date,discount,tax_rate,status,note,print_size,print_orientation,created_by,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      businessId,
      number,
      b.type ?? 'sale',
      b.contactId,
      b.date || today(),
      b.dueDate || today(),
      Number(b.discount || 0),
      Number(b.taxRate ?? business.tax_rate ?? 9),
      b.status ?? 'unpaid',
      b.note ?? '',
      b.printSize ?? 'A4',
      b.printOrientation ?? 'portrait',
      req.user.name,
      new Date().toISOString(),
    ],
  )
  saveItems(id, b.items)
  stockDelta(b.type ?? 'sale', b.items.map((i) => ({ product_id: i.productId, qty: i.qty })), 1)
  logAction(req.user, `فاکتور ${number} را صادر کرد`)

  // ارسال خودکار به سامانهٔ مودیان (در صورت فعال بودن و کامل بودن کارپوشه)
  const autoTax = taxConfigFor(businessId)
  if (autoTax.autoSend && autoTax.memoryId && autoTax.economicCode && (b.type ?? 'sale') === 'sale') {
    sendTaxInvoice(req, { invoiceId: id }).catch((err) => console.error('[moadian] auto-send failed:', err?.message ?? err))
  }
  res.status(201).json(invoiceWithItems(get('SELECT * FROM invoices WHERE id = ?', [id])))
})

app.put('/api/invoices/:id', requireAuth, requireRole('admin', 'accountant', 'seller'), (req, res) => {
  const row = get('SELECT * FROM invoices WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'فاکتور یافت نشد.' })
  if (!ownsBusiness(req, row.business_id)) return res.status(403).json({ error: 'دسترسی ندارد.' })
  const oldItems = all('SELECT * FROM invoice_items WHERE invoice_id = ?', [row.id])
  stockDelta(row.type, oldItems, -1)

  const b = req.body ?? {}
  run(
    `UPDATE invoices SET number=?, type=?, contact_id=?, date=?, due_date=?, discount=?, tax_rate=?, status=?, note=?, print_size=?, print_orientation=? WHERE id=?`,
    [
      b.number ?? row.number,
      b.type ?? row.type,
      b.contactId ?? row.contact_id,
      b.date ?? row.date,
      b.dueDate ?? row.due_date,
      Number(b.discount ?? row.discount),
      Number(b.taxRate ?? row.tax_rate),
      b.status ?? row.status,
      b.note ?? row.note,
      b.printSize ?? row.print_size,
      b.printOrientation ?? row.print_orientation,
      row.id,
    ],
  )
  if (Array.isArray(b.items)) {
    saveItems(row.id, b.items)
    stockDelta(b.type ?? row.type, b.items.map((i) => ({ product_id: i.productId, qty: i.qty })), 1)
  } else {
    stockDelta(row.type, oldItems, 1)
  }
  logAction(req.user, `فاکتور ${b.number ?? row.number} را ویرایش کرد`)
  res.json(invoiceWithItems(get('SELECT * FROM invoices WHERE id = ?', [row.id])))
})

app.delete('/api/invoices/:id', requireAuth, requireRole('admin', 'accountant'), (req, res) => {
  const row = get('SELECT * FROM invoices WHERE id = ?', [req.params.id])
  if (!row) return res.status(404).json({ error: 'فاکتور یافت نشد.' })
  if (!ownsBusiness(req, row.business_id)) return res.status(403).json({ error: 'دسترسی ندارد.' })
  const items = all('SELECT * FROM invoice_items WHERE invoice_id = ?', [row.id])
  stockDelta(row.type, items, -1)
  run('DELETE FROM invoice_items WHERE invoice_id = ?', [row.id])
  run('DELETE FROM invoices WHERE id = ?', [row.id])
  logAction(req.user, `فاکتور ${row.number} را حذف کرد`)
  res.json({ ok: true })
})

/* -------------------------------- settings -------------------------------- */

app.put('/api/settings', requireAuth, requireRole('admin'), (req, res) => {
  if (!isSuper(req.user)) return res.status(403).json({ error: 'تنظیمات عمومی فقط توسط ادمین کل قابل تغییر است.' })
  const body = req.body ?? {}
  for (const [key, value] of Object.entries(body)) {
    if (['siteName', 'tagline', 'supportPhone', 'defaultTaxRate', 'invoicePrefix', 'currency', 'allowSignup', 'maintenance', 'salesTarget'].includes(key)) {
      setSetting(key, value)
    }
  }
  logAction(req.user, 'تنظیمات سیستم را به‌روزرسانی کرد')
  res.json(getSettings())
})

/* -------------------------------- auth: change password -------------------------------- */

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const current = String(req.body?.currentPassword ?? '')
  const next = String(req.body?.newPassword ?? '')
  if (!current || !next) return res.status(400).json({ error: 'رمز فعلی و رمز جدید را وارد کنید.' })
  if (next.length < 6) return res.status(400).json({ error: 'رمز جدید باید حداقل ۶ کاراکتر باشد.' })
  const row = get('SELECT * FROM users WHERE id = ?', [req.user.id])
  if (!row || !bcrypt.compareSync(current, row.password_hash)) return res.status(400).json({ error: 'رمز فعلی اشتباه است.' })
  run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(next, 10), req.user.id])
  logAction(req.user, 'رمز عبور خود را تغییر داد')
  res.json({ ok: true })
})

app.get('/api/backup/db', requireAuth, requireRole('superadmin', 'admin'), (req, res) => {
  const dbPath = path.resolve(process.env.SINA_DB || path.join(process.env.SINA_DATA_DIR || path.join(ROOT, 'data'), 'sinafactor.db'))
  if (!fs.existsSync(dbPath)) return res.status(404).json({ error: 'فایل پایگاه‌داده پیدا نشد.' })
  // ابتدا WAL را در فایل اصلی بنویس تا پشتیبان کامل باشد.
  try {
    all('PRAGMA wal_checkpoint(FULL)')
  } catch {
    /* ignore */
  }
  logAction(req.user, 'پشتیبان پایگاه‌داده را دانلود کرد')
  const name = `sinafactor-backup-${new Date().toISOString().slice(0, 10)}.db`
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`)
  fs.createReadStream(dbPath).pipe(res)
})




/* ------------------------------ سامانه مودیان ----------------------------- */

function taxBusiness(req, requested) {
  return scopedBusiness(req, requested) || null
}

function moadianApi() {
  return normalizeApi(getSettings().moadianApi ?? {})
}

function taxConfigFor(businessId) {
  const row = get('SELECT * FROM tax_config WHERE business_id = ?', [businessId])
  return normalizeConfig(row ?? { businessId })
}

function userTaxConfigFor(userId) {
  const row = get('SELECT * FROM user_tax_config WHERE user_id = ?', [userId])
  return row ? normalizeConfig(row) : null
}

/** کارپوشهٔ شخصی کاربر بر کارپوشهٔ کسب‌وکار اولویت دارد. */
function effectiveTaxConfig(req, businessId) {
  const own = userTaxConfigFor(req.user.id)
  if (own && own.memoryId) return { config: { ...own, businessId }, scope: 'user', inherited: false }
  const biz = taxConfigFor(businessId)
  if (biz.memoryId) return { config: { ...biz, businessId }, scope: 'business', inherited: true }
  return { config: { ...biz, businessId }, scope: 'none', inherited: false }
}

function publicApiInfo(api) {
  return {
    enabled: api.enabled,
    defaultMode: api.defaultMode,
    sandboxUrl: api.sandboxUrl,
    productionUrl: api.productionUrl,
    apiPrefix: api.apiPrefix,
    timeoutMs: api.timeoutMs,
  }
}

function buildConfigFromBody(body, base) {
  const config = normalizeConfig({
    business_id: body.businessId ?? base.businessId,
    memory_id: body.memoryId ?? base.memoryId,
    economic_code: body.economicCode ?? base.economicCode,
    client_id: body.clientId ?? base.clientId,
    private_key: typeof body.privateKey === 'string' && body.privateKey.trim() ? body.privateKey.trim() : base.privateKey,
    certificate: typeof body.certificate === 'string' && body.certificate.trim() ? body.certificate.trim() : base.certificate,
    mode: body.mode ?? base.mode,
    endpoint: body.endpoint ?? base.endpoint,
    auto_send: body.autoSend ?? base.autoSend,
  })
  if (body.clearPrivateKey === true) config.privateKey = ''
  if (body.clearCertificate === true) config.certificate = ''
  return config
}

function saveBusinessTaxConfig(businessId, body) {
  const current = taxConfigFor(businessId)
  const config = buildConfigFromBody({ ...body, businessId }, current)
  const errors = validateConfig(config)
  if (errors.length) return { ok: false, error: errors.join(' ') }
  run(
    `INSERT INTO tax_config(business_id,memory_id,economic_code,client_id,private_key,certificate,mode,endpoint,auto_send,active,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(business_id) DO UPDATE SET
       memory_id=excluded.memory_id, economic_code=excluded.economic_code, client_id=excluded.client_id,
       private_key=excluded.private_key, certificate=excluded.certificate, mode=excluded.mode, endpoint=excluded.endpoint,
       auto_send=excluded.auto_send, active=excluded.active, updated_at=excluded.updated_at`,
    [businessId, config.memoryId, config.economicCode, config.clientId, config.privateKey, config.certificate, config.mode, config.endpoint, config.autoSend ? 1 : 0, body.active === false ? 0 : 1, new Date().toISOString()],
  )
  return { ok: true, config }
}

function saveUserTaxConfig(userId, businessId, body) {
  const current = userTaxConfigFor(userId) ?? normalizeConfig({ businessId })
  const config = buildConfigFromBody({ ...body, businessId: businessId ?? current.businessId }, current)
  const errors = validateConfig(config)
  if (errors.length) return { ok: false, error: errors.join(' ') }
  run(
    `INSERT INTO user_tax_config(user_id,business_id,memory_id,economic_code,client_id,private_key,certificate,mode,endpoint,auto_send,active,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(user_id) DO UPDATE SET
       business_id=excluded.business_id, memory_id=excluded.memory_id, economic_code=excluded.economic_code,
       client_id=excluded.client_id, private_key=excluded.private_key, certificate=excluded.certificate, mode=excluded.mode,
       endpoint=excluded.endpoint, auto_send=excluded.auto_send, active=excluded.active, updated_at=excluded.updated_at`,
    [userId, config.businessId, config.memoryId, config.economicCode, config.clientId, config.privateKey, config.certificate, config.mode, config.endpoint, config.autoSend ? 1 : 0, body.active === false ? 0 : 1, new Date().toISOString()],
  )
  return { ok: true, config }
}

/* ------------------------- کارپوشهٔ شخصی هر کاربر ------------------------- */

app.get('/api/moadian/settings', requireAuth, (req, res) => {
  const businessId = taxBusiness(req, req.query.businessId)
  if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })
  const { config, scope, inherited } = effectiveTaxConfig(req, businessId)
  res.json({
    ...publicConfig(config),
    scope,
    inherited,
    api: publicApiInfo(moadianApi()),
    defaults: DEFAULT_ENDPOINTS,
    invoiceTypes: INVOICE_TYPE,
    kinds: INVOICE_KIND,
    statuses: MOADIAN_STATUS,
  })
})

app.put('/api/moadian/settings', requireAuth, requireRole('admin', 'accountant', 'seller'), (req, res) => {
  const body = req.body ?? {}
  const businessId = taxBusiness(req, body.businessId)
  if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })

  if (body.clear === true) {
    run('DELETE FROM user_tax_config WHERE user_id = ?', [req.user.id])
    logAction(req.user, 'کارپوشهٔ شخصی سامانهٔ مودیان را حذف کرد')
    return res.json({ ...publicConfig(taxConfigFor(businessId)), scope: 'business' })
  }

  const result = saveUserTaxConfig(req.user.id, businessId, body)
  if (!result.ok) return res.status(400).json({ error: result.error })
  logAction(req.user, 'کارپوشهٔ شخصی سامانهٔ مودیان را به‌روزرسانی کرد')
  const fresh = effectiveTaxConfig(req, businessId)
  res.json({ ...publicConfig(fresh.config), scope: fresh.scope, inherited: fresh.inherited })
})

app.post('/api/moadian/test', requireAuth, (req, res) => {
  const businessId = taxBusiness(req, req.body?.businessId)
  if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })
  const config = req.body?.memoryId ? buildConfigFromBody(req.body, normalizeConfig({ businessId })) : effectiveTaxConfig(req, businessId).config
  testConnection(config, moadianApi()).then((result) => res.status(result.ok ? 200 : 400).json(result))
})

/* --------------------------- مدیریت در پنل ادمین --------------------------- */

app.get('/api/moadian/admin', requireAuth, requireRole(), (req, res) => {
  const api = moadianApi()
  const businesses = camelAll(all('SELECT * FROM businesses ORDER BY created_at')).map((b) => {
    const row = get('SELECT * FROM tax_config WHERE business_id = ?', [b.id])
    return { id: b.id, name: b.name, config: row ? publicConfig(normalizeConfig(row)) : null }
  })
  const users = camelAll(all('SELECT * FROM users ORDER BY created_at')).map((u) => {
    const row = get('SELECT * FROM user_tax_config WHERE user_id = ?', [u.id])
    return {
      id: u.id,
      name: u.name,
      role: u.role,
      businessId: u.businessId,
      businessName: get('SELECT name FROM businesses WHERE id = ?', [u.businessId])?.name ?? '—',
      config: row ? publicConfig(normalizeConfig(row)) : null,
    }
  })
  res.json({
    api: publicApiInfo(api),
    defaults: DEFAULT_ENDPOINTS,
    businesses,
    users,
    stats: {
      businessCartables: businesses.filter((b) => b.config?.ready).length,
      userCartables: users.filter((u) => u.config?.ready).length,
      sent: Number(get('SELECT COUNT(*) AS c FROM tax_invoices').c),
      accepted: Number(get("SELECT COUNT(*) AS c FROM tax_invoices WHERE status = 'accepted'").c),
    },
  })
})

app.put('/api/moadian/admin/api', requireAuth, requireRole(), (req, res) => {
  const api = normalizeApi(req.body ?? {})
  setSetting('moadianApi', api)
  logAction(req.user, 'تنظیمات اتصال سامانهٔ مودیان را تغییر داد')
  res.json(publicApiInfo(api))
})

app.put('/api/moadian/admin/business/:id', requireAuth, requireRole(), (req, res) => {
  const business = get('SELECT * FROM businesses WHERE id = ?', [req.params.id])
  if (!business) return res.status(404).json({ error: 'کسب‌وکار یافت نشد.' })
  const result = saveBusinessTaxConfig(business.id, req.body ?? {})
  if (!result.ok) return res.status(400).json({ error: result.error })
  logAction(req.user, `کارپوشهٔ مودیان کسب‌وکار ${business.name} را به‌روزرسانی کرد`)
  res.json(publicConfig(result.config))
})

app.put('/api/moadian/admin/user/:id', requireAuth, requireRole(), (req, res) => {
  const target = get('SELECT * FROM users WHERE id = ?', [req.params.id])
  if (!target) return res.status(404).json({ error: 'کاربر یافت نشد.' })
  const body = req.body ?? {}
  if (body.clear === true) {
    run('DELETE FROM user_tax_config WHERE user_id = ?', [target.id])
    return res.json({ ok: true })
  }
  const result = saveUserTaxConfig(target.id, body.businessId ?? target.business_id, body)
  if (!result.ok) return res.status(400).json({ error: result.error })
  logAction(req.user, `کارپوشهٔ مودیان کاربر ${target.name} را به‌روزرسانی کرد`)
  res.json(publicConfig(result.config))
})

app.post('/api/moadian/admin/test', requireAuth, requireRole(), async (req, res) => {
  const body = req.body ?? {}
  let config = null
  if (body.scope === 'user' && body.id) config = userTaxConfigFor(body.id)
  else if (body.scope === 'business' && body.id) config = taxConfigFor(body.id)
  if (!config) return res.status(400).json({ error: 'کارپوشه‌ای برای تست یافت نشد.' })
  const result = await testConnection(config, moadianApi())
  res.status(result.ok ? 200 : 400).json(result)
})

/* --------------------------- ارسال صورتحساب‌ها --------------------------- */

function taxRow(id) {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [id])
  return row ? camel(row) : null
}

function canSeeAllTax(req) {
  return isSuper(req.user) || req.user.role === 'admin'
}

app.get('/api/moadian/invoices', requireAuth, (req, res) => {
  const businessId = taxBusiness(req, req.query.businessId)
  if (!businessId) return res.status(400).json({ error: 'کسب‌وکار مشخص نیست.' })
  const rows = canSeeAllTax(req)
    ? all('SELECT * FROM tax_invoices WHERE business_id = ? ORDER BY created_at DESC', [businessId])
    : all('SELECT * FROM tax_invoices WHERE business_id = ? AND user_id = ? ORDER BY created_at DESC', [businessId, req.user.id])
  res.json(camelAll(rows))
})

app.get('/api/moadian/invoices/:id', requireAuth, (req, res) => {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'صورتحساب یافت نشد.' })
  if (!canSeeAllTax(req) && row.user_id && row.user_id !== req.user.id) return res.status(403).json({ error: 'این صورتحساب متعلق به کاربر دیگری است.' })
  res.json(camel(row))
})

app.get('/api/moadian/invoices/:id/payload', requireAuth, (req, res) => {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'صورتحساب یافت نشد.' })
  if (!canSeeAllTax(req) && row.user_id && row.user_id !== req.user.id) return res.status(403).json({ error: 'دسترسی ندارد.' })
  let payload = null
  try {
    payload = row.payload ? JSON.parse(row.payload) : null
  } catch {
    payload = null
  }
  let response = null
  try {
    response = row.response ? JSON.parse(row.response) : null
  } catch {
    response = null
  }
  res.json({ payload, response, error: row.error })
})

async function sendTaxInvoice(req, { invoiceId, kind = 'normal', invoiceType = 'type1', pattern = '1', referenceTaxId = '' }) {
  const invoice = get('SELECT * FROM invoices WHERE id = ?', [invoiceId])
  if (!invoice) return { ok: false, error: 'فاکتور یافت نشد.' }
  if (!ownsBusiness(req, invoice.business_id)) return { ok: false, error: 'دسترسی ندارد.' }
  if (invoice.type === 'proforma') return { ok: false, error: 'پیش‌فاکتور قابل ارسال به سامانهٔ مودیان نیست؛ ابتدا آن را به فاکتور فروش تبدیل کنید.' }

  const business = get('SELECT * FROM businesses WHERE id = ?', [invoice.business_id])
  const contact = invoice.contact_id ? get('SELECT * FROM contacts WHERE id = ?', [invoice.contact_id]) : null
  const items = all('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY rowid', [invoice.id]).map((item) => ({
    ...item,
    unit: item.product_id ? get('SELECT unit FROM products WHERE id = ?', [item.product_id])?.unit : '',
  }))
  if (!items.length) return { ok: false, error: 'این فاکتور ردیف کالا ندارد.' }

  const { config } = effectiveTaxConfig(req, invoice.business_id)
  if (!config.memoryId || !config.economicCode) {
    return { ok: false, error: 'ابتدا کارپوشهٔ خود (شناسهٔ حافظه و کد اقتصادی) را در تنظیمات سامانهٔ مودیان تکمیل کنید.', needsConfig: true }
  }

  if (kind === 'normal') {
    const duplicate = get(
      "SELECT id FROM tax_invoices WHERE invoice_id = ? AND kind = 'normal' AND status IN ('sent','accepted')",
      [invoice.id],
    )
    if (duplicate) return { ok: false, error: 'این فاکتور قبلاً به سامانه ارسال شده است.' }
  }

  const api = moadianApi()
  const payload = buildInvoicePayload({ invoice, items, contact, business, config, kind, referenceTaxId, invoiceType })
  const provisionalTaxId = payload.header.taxid

  const id = uid('tax')
  const now = new Date().toISOString()
  run(
    `INSERT INTO tax_invoices(id,business_id,user_id,invoice_id,kind,invoice_type,pattern,status,tax_id,invoice_number,buyer_name,buyer_economic_code,amount,tax_amount,payload,created_by,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      invoice.business_id,
      req.user.id,
      invoice.id,
      kind,
      invoiceType,
      pattern,
      'sent',
      provisionalTaxId,
      invoice.number,
      contact?.name ?? '',
      String(contact?.tax_id ?? ''),
      payload.total.total,
      payload.total.tax,
      JSON.stringify(payload),
      req.user.name,
      now,
      now,
    ],
  )

  const result = await submitInvoice({ payload, config, api })
  run(
    `UPDATE tax_invoices SET status=?, tax_id=?, reference_id=?, uid=?, reference_tax_id=?, response=?, error=?, sent_at=?, updated_at=? WHERE id=?`,
    [
      result.status,
      result.taxId || provisionalTaxId,
      result.referenceId ?? '',
      result.uid ?? '',
      referenceTaxId,
      JSON.stringify(result.response ?? {}),
      result.error ?? '',
      result.status === 'accepted' || result.status === 'rejected' ? now : null,
      new Date().toISOString(),
      id,
    ],
  )

  if (kind === 'cancel' && result.status === 'accepted' && referenceTaxId) {
    run("UPDATE tax_invoices SET status='canceled', updated_at=? WHERE tax_id=? AND business_id=? AND kind='normal'", [new Date().toISOString(), referenceTaxId, invoice.business_id])
  }
  if (kind === 'corrective' && result.status === 'accepted' && referenceTaxId) {
    run("UPDATE tax_invoices SET status='corrected', updated_at=? WHERE tax_id=? AND business_id=? AND kind='normal'", [new Date().toISOString(), referenceTaxId, invoice.business_id])
  }

  logAction(req.user, `صورتحساب ${invoice.number} را به سامانهٔ مودیان ${result.status === 'accepted' ? 'ارسال کرد' : 'ارسال کرد (ناموفق)'}`)
  return { ok: result.status === 'accepted', row: taxRow(id), error: result.error }
}

app.post('/api/moadian/invoices', requireAuth, requireRole('admin', 'accountant', 'seller'), async (req, res) => {
  const body = req.body ?? {}
  if (!body.invoiceId) return res.status(400).json({ error: 'فاکتور را انتخاب کنید.' })
  const result = await sendTaxInvoice(req, {
    invoiceId: String(body.invoiceId),
    kind: ['normal', 'corrective', 'cancel', 'return'].includes(body.kind) ? body.kind : 'normal',
    invoiceType: body.invoiceType ?? 'type1',
    pattern: body.pattern ?? '1',
    referenceTaxId: String(body.referenceTaxId ?? ''),
  })
  if (!result.row) return res.status(400).json({ error: result.error ?? 'ارسال ناموفق بود.', needsConfig: result.needsConfig })
  res.status(result.ok ? 201 : 200).json({ ...result.row, error: result.error })
})

app.post('/api/moadian/invoices/bulk', requireAuth, requireRole('admin', 'accountant', 'seller'), async (req, res) => {
  const ids = Array.isArray(req.body?.invoiceIds) ? req.body.invoiceIds : []
  if (!ids.length) return res.status(400).json({ error: 'حداقل یک فاکتور انتخاب کنید.' })
  const results = []
  for (const invoiceId of ids.slice(0, 200)) {
    const result = await sendTaxInvoice(req, { invoiceId: String(invoiceId), invoiceType: req.body?.invoiceType ?? 'type1' })
    results.push({ invoiceId, ok: result.ok, error: result.error, row: result.row })
  }
  const accepted = results.filter((r) => r.ok).length
  res.json({ total: results.length, accepted, failed: results.length - accepted, results })
})

app.post('/api/moadian/invoices/:id/retry', requireAuth, requireRole('admin', 'accountant', 'seller'), async (req, res) => {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'صورتحساب یافت نشد.' })
  if (!canSeeAllTax(req) && row.user_id && row.user_id !== req.user.id) return res.status(403).json({ error: 'این صورتحساب متعلق به کاربر دیگری است.' })
  if (!row.invoice_id) return res.status(400).json({ error: 'فاکتور مرتبط یافت نشد.' })
  const result = await sendTaxInvoice(req, { invoiceId: row.invoice_id, kind: row.kind, invoiceType: row.invoice_type, pattern: row.pattern, referenceTaxId: row.reference_tax_id })
  if (!result.row) return res.status(400).json({ error: result.error ?? 'تلاش دوباره ناموفق بود.' })
  res.json(result.row)
})

app.post('/api/moadian/invoices/:id/cancel', requireAuth, requireRole('admin', 'accountant'), async (req, res) => {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'صورتحساب یافت نشد.' })
  if (!canSeeAllTax(req) && row.user_id && row.user_id !== req.user.id) return res.status(403).json({ error: 'این صورتحساب متعلق به کاربر دیگری است.' })
  if (row.status !== 'accepted' && row.status !== 'sent') return res.status(400).json({ error: 'فقط صورتحساب ارسال‌شده یا تأییدشده قابل ابطال است.' })
  if (!row.invoice_id) return res.status(400).json({ error: 'فاکتور مرتبط یافت نشد.' })
  const result = await sendTaxInvoice(req, {
    invoiceId: row.invoice_id,
    kind: 'cancel',
    invoiceType: row.invoice_type,
    pattern: row.pattern,
    referenceTaxId: row.tax_id,
  })
  if (!result.row) return res.status(400).json({ error: result.error ?? 'ابطال ناموفق بود.' })
  if (result.ok) run("UPDATE tax_invoices SET status='canceled', updated_at=? WHERE id=?", [new Date().toISOString(), row.id])
  res.json(result.row)
})

app.post('/api/moadian/invoices/:id/correct', requireAuth, requireRole('admin', 'accountant'), async (req, res) => {
  const row = get('SELECT * FROM tax_invoices WHERE id = ?', [req.params.id])
  if (!row || !ownsBusiness(req, row.business_id)) return res.status(404).json({ error: 'صورتحساب یافت نشد.' })
  if (!canSeeAllTax(req) && row.user_id && row.user_id !== req.user.id) return res.status(403).json({ error: 'این صورتحساب متعلق به کاربر دیگری است.' })
  if (!row.invoice_id) return res.status(400).json({ error: 'فاکتور مرتبط یافت نشد.' })
  const result = await sendTaxInvoice(req, {
    invoiceId: row.invoice_id,
    kind: 'corrective',
    invoiceType: row.invoice_type,
    pattern: row.pattern,
    referenceTaxId: row.tax_id,
  })
  if (!result.row) return res.status(400).json({ error: result.error ?? 'ارسال اصلاحی ناموفق بود.' })
  res.json(result.row)
})

const EXPORTABLE = {
  invoices: 'فاکتورها',
  invoice_items: 'ردیف فاکتورها',
  products: 'کالاها',
  categories: 'دسته‌بندی‌ها',
  contacts: 'طرف حساب‌ها',
  accounts: 'حساب‌ها',
  payments: 'دریافت و پرداخت',
  checks: 'چک‌ها',
  installments: 'اقساط',
  tax_invoices: 'سامانه مودیان',
  users: 'کاربران',
  businesses: 'کسب‌وکارها',
  logs: 'گزارش فعالیت',
}

function exportRows(resource, req) {
  const businessId = req.query.businessId && isSuper(req.user) ? req.query.businessId : req.user.business_id
  const scopedTable = (table, where = '') => {
    if (isSuper(req.user) && !req.query.businessId) return camelAll(all(`SELECT * FROM ${table} ${where}`))
    const w = where ? `${where} AND business_id = ?` : 'WHERE business_id = ?'
    return camelAll(all(`SELECT * FROM ${table} ${w}`, [businessId]))
  }

  switch (resource) {
    case 'invoices': {
      const rows = scopedTable('invoices')
      return rows.map((r) => {
        const items = all('SELECT * FROM invoice_items WHERE invoice_id = ?', [r.id])
        const subtotal = items.reduce((s, i) => s + i.qty * i.price - i.discount, 0)
        const total = Math.max(0, subtotal - r.discount) * (1 + r.taxRate / 100)
        return {
          شماره: r.number,
          نوع: r.type,
          تاریخ: r.date,
          سررسید: r.dueDate,
          طرف_حساب: get('SELECT name FROM contacts WHERE id = ?', [r.contactId])?.name ?? '',
          مبلغ_کل: Math.round(total),
          وضعیت: r.status,
          صادرکننده: r.createdBy,
          توضیحات: r.note,
        }
      })
    }
    case 'invoice_items': {
      const rows = scopedTable('invoices')
      const out = []
      for (const r of rows) {
        for (const it of all('SELECT * FROM invoice_items WHERE invoice_id = ?', [r.id])) {
          out.push({
            شماره_فاکتور: r.number,
            کالا: it.name,
            تعداد: it.qty,
            قیمت_واحد: it.price,
            تخفیف: it.discount,
            جمع: it.qty * it.price - it.discount,
          })
        }
      }
      return out
    }
    case 'products':
      return scopedTable('products').map((p) => ({
        نام: p.name,
        دسته: get('SELECT name FROM categories WHERE id = ?', [p.categoryId])?.name ?? '',
        کد: p.sku,
        بارکد: p.barcode,
        واحد: p.unit,
        قیمت_خرید: p.cost,
        قیمت_فروش: p.price,
        موجودی: p.stock,
        نقطه_سفارش: p.minStock,
      }))
    case 'categories':
      return scopedTable('categories').map((c) => ({
        نام: c.name,
        والد: c.parentId ? get('SELECT name FROM categories WHERE id = ?', [c.parentId])?.name ?? '' : '—',
        سطح: c.parentId ? 'زیرشاخه' : 'شاخه اصلی',
      }))
    case 'contacts':
      return scopedTable('contacts').map((c) => ({
        نام: c.name,
        نوع: c.kind === 'company' ? 'حقوقی' : 'حقیقی',
        نقش: c.role === 'supplier' ? 'تأمین‌کننده' : c.role === 'both' ? 'مشتری و تأمین‌کننده' : 'مشتری',
        موبایل: c.phone,
        ایمیل: c.email,
        آدرس: c.address,
        کد_اقتصادی: c.taxId,
      }))
    case 'accounts':
      return scopedTable('accounts').map((a) => ({
        نام: a.name,
        نوع: a.type,
        بانک: a.bank,
        شماره: a.number,
        موجودی: a.balance,
        وضعیت: Number(a.active) ? 'فعال' : 'غیرفعال',
      }))
    case 'users':
      return (isSuper(req.user) ? all('SELECT * FROM users') : all('SELECT * FROM users WHERE business_id = ?', [req.user.business_id])).map((u) => ({
        نام: u.name,
        موبایل: u.mobile,
        نام_کاربری: u.username,
        نقش: u.role,
        کسب_وکار: get('SELECT name FROM businesses WHERE id = ?', [u.business_id])?.name ?? '—',
        وضعیت: Number(u.active) ? 'فعال' : 'غیرفعال',
        آخرین_ورود: u.last_login ?? '',
      }))
    case 'businesses':
      return camelAll(all('SELECT * FROM businesses')).map((b) => ({
        نام: b.name,
        مالک: b.owner,
        تلفن: b.phone,
        ایمیل: b.email,
        پلن: b.plan,
        وضعیت: Number(b.active) ? 'فعال' : 'غیرفعال',
        پیش_شماره_فاکتور: b.invoicePrefix,
      }))
    case 'tax_invoices':
      return (canSeeAllTax(req)
        ? scopedTable('tax_invoices')
        : camelAll(all('SELECT * FROM tax_invoices WHERE business_id = ? AND user_id = ? ORDER BY created_at DESC', [businessId, req.user.id]))
      ).map((t) => ({
        شماره_فاکتور: t.invoiceNumber,
        نوع_عملیات: t.kind,
        شماره_مالیاتی: t.taxId,
        شناسه_مرجع: t.referenceId,
        طرف_حساب: t.buyerName,
        کد_اقتصادی_خریدار: t.buyerEconomicCode,
        مبلغ_کل: Math.round(Number(t.amount ?? 0)),
        مالیات: Math.round(Number(t.taxAmount ?? 0)),
        وضعیت: t.status,
        تاریخ_ارسال: t.sentAt ?? '',
        خطا: t.error ?? '',
      }))
    case 'logs':
      return camelAll(all('SELECT * FROM logs ORDER BY at DESC LIMIT 1000')).map((l) => ({
        کاربر: l.userName,
        فعالیت: l.action,
        زمان: l.at,
      }))
    default: {
      const rows = scopedTable(resource)
      return rows.map((r) => {
        const flat = {}
        for (const [k, v] of Object.entries(r)) {
          if (['businessId', 'createdAt', 'id'].includes(k)) continue
          flat[toSnake(k)] = v
        }
        return flat
      })
    }
  }
}

app.get('/api/export/:resource', requireAuth, (req, res) => {
  const resource = req.params.resource
  const rows = exportRows(resource, req)
  const wb = XLSX.utils.book_new()
  const ws = rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['داده‌ای برای خروجی وجود ندارد']])
  ws['!cols'] = Object.keys(rows[0] ?? {}).map(() => ({ wch: 18 }))
  XLSX.utils.book_append_sheet(wb, ws, (EXPORTABLE[resource] ?? resource).slice(0, 28))
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  const filename = `sina-factor-${resource}-${today()}.xlsx`
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(buffer)
})

app.get('/api/export-all', requireAuth, (req, res) => {
  const wb = XLSX.utils.book_new()
  for (const [resource, label] of Object.entries(EXPORTABLE)) {
    if (resource === 'businesses' && !isSuper(req.user)) continue
    if (resource === 'users' && req.user.role !== 'admin') continue
    const rows = exportRows(resource, req)
    const ws = rows.length ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['داده‌ای وجود ندارد']])
    XLSX.utils.book_append_sheet(wb, ws, label.slice(0, 28))
  }
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition', `attachment; filename="sina-factor-full-${today()}.xlsx"`)
  res.send(buffer)
})

/* --------------------------------- health --------------------------------- */

app.get('/api/health', (_req, res) => {
  try {
    const row = get('SELECT 1 AS ok')
    res.json({ ok: true, db: Number(row?.ok) === 1, time: new Date().toISOString(), version: '2.0.0', env: process.env.NODE_ENV || 'development' })
  } catch (e) {
    res.status(503).json({ ok: false, db: false, error: 'پایگاه داده در دسترس نیست.' })
  }
})

app.get('/api/ready', requireAuth, (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

/* ------------------------------ static files ------------------------------ */

function resolveDistDir() {
  const candidates = [
    process.env.SINA_DIST,
    path.join(ROOT, 'dist'),
    path.join(ROOT, 'public'),
    path.join(process.cwd(), 'dist'),
    path.join(process.cwd(), 'public'),
  ].filter(Boolean)
  for (const c of candidates) {
    const abs = path.resolve(c)
    if (fs.existsSync(path.join(abs, 'index.html'))) return abs
  }
  return path.resolve(process.env.SINA_DIST || path.join(ROOT, 'dist'))
}

const distDir = resolveDistDir()
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }))
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'))
  })
} else {
  console.warn(`[server] فایل فرانت پیدا نشد: ${distDir} — ابتدا npm run build را اجرا کنید یا SINA_DIST را تنظیم کنید.`)
}

app.use((req, res) => {
  res.status(404).json({ error: `مسیر یافت نشد: ${req.method} ${req.originalUrl}` })
})

// Centralized error handler — never leak stack traces in production.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  console.error('server error:', err?.stack || err)
  const status = Number(err?.status) || Number(err?.statusCode) || 500
  res.status(status).json({
    error: process.env.NODE_ENV === 'production' ? 'خطای داخلی سرور.' : String(err?.message || 'خطای داخلی سرور.'),
  })
})
