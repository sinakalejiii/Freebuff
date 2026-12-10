import { DatabaseSync } from 'node:sqlite'
import bcrypt from 'bcryptjs'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { seedDatabase } from './seed.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const ROOT = path.resolve(here, '..')
export const DATA_DIR = path.resolve(process.env.SINA_DATA_DIR || path.join(ROOT, 'data'))
const DB_PATH = path.resolve(process.env.SINA_DB || path.join(DATA_DIR, 'sinafactor.db'))

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true })

export const db = new DatabaseSync(DB_PATH)

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  owner TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  economic_code TEXT DEFAULT '',
  plan TEXT DEFAULT 'trial',
  active INTEGER DEFAULT 1,
  color TEXT DEFAULT '#4f46e5',
  invoice_prefix TEXT DEFAULT 'INV',
  tax_rate REAL DEFAULT 9,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mobile TEXT NOT NULL UNIQUE,
  email TEXT DEFAULT '',
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer',
  business_id TEXT,
  active INTEGER DEFAULT 1,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  last_login TEXT
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT DEFAULT 'bank',
  bank TEXT DEFAULT '',
  number TEXT DEFAULT '',
  balance REAL DEFAULT 0,
  active INTEGER DEFAULT 1,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT DEFAULT 'person',
  role TEXT DEFAULT 'customer',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  tax_id TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  category_id TEXT,
  name TEXT NOT NULL,
  sku TEXT DEFAULT '',
  barcode TEXT DEFAULT '',
  unit TEXT DEFAULT 'عدد',
  price REAL DEFAULT 0,
  cost REAL DEFAULT 0,
  stock REAL DEFAULT 0,
  min_stock REAL DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  number TEXT NOT NULL,
  type TEXT DEFAULT 'sale',
  contact_id TEXT,
  date TEXT NOT NULL,
  due_date TEXT,
  discount REAL DEFAULT 0,
  tax_rate REAL DEFAULT 9,
  status TEXT DEFAULT 'unpaid',
  note TEXT DEFAULT '',
  print_size TEXT DEFAULT 'A4',
  print_orientation TEXT DEFAULT 'portrait',
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id TEXT PRIMARY KEY,
  invoice_id TEXT NOT NULL,
  product_id TEXT,
  name TEXT NOT NULL,
  qty REAL DEFAULT 1,
  price REAL DEFAULT 0,
  discount REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  type TEXT DEFAULT 'receive',
  contact_id TEXT,
  account_id TEXT,
  amount REAL DEFAULT 0,
  date TEXT NOT NULL,
  method TEXT DEFAULT 'transfer',
  invoice_id TEXT,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checks (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  type TEXT DEFAULT 'received',
  contact_id TEXT,
  account_id TEXT,
  bank TEXT DEFAULT '',
  number TEXT DEFAULT '',
  amount REAL DEFAULT 0,
  due_date TEXT,
  status TEXT DEFAULT 'pending',
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS installments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  contact_id TEXT,
  title TEXT NOT NULL,
  total REAL DEFAULT 0,
  count INTEGER DEFAULT 1,
  paid_count INTEGER DEFAULT 0,
  start_date TEXT,
  status TEXT DEFAULT 'active',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  action TEXT,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

-- سامانه مودیان: تنظیمات کارپوشهٔ هر کسب‌وکار
CREATE TABLE IF NOT EXISTS tax_config (
  business_id TEXT PRIMARY KEY,
  memory_id TEXT DEFAULT '',
  economic_code TEXT DEFAULT '',
  client_id TEXT DEFAULT '',
  private_key TEXT DEFAULT '',
  certificate TEXT DEFAULT '',
  mode TEXT DEFAULT 'production',
  endpoint TEXT DEFAULT '',
  auto_send INTEGER DEFAULT 0,
  updated_at TEXT
);

-- سامانه مودیان: صورتحساب‌های الکترونیکی ارسال‌شده و وضعیت آن‌ها
CREATE TABLE IF NOT EXISTS tax_invoices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL,
  invoice_id TEXT,
  kind TEXT DEFAULT 'normal',
  invoice_type TEXT DEFAULT 'type1',
  pattern TEXT DEFAULT '1',
  status TEXT DEFAULT 'draft',
  tax_id TEXT DEFAULT '',
  reference_id TEXT DEFAULT '',
  uid TEXT DEFAULT '',
  reference_tax_id TEXT DEFAULT '',
  invoice_number TEXT DEFAULT '',
  buyer_name TEXT DEFAULT '',
  buyer_economic_code TEXT DEFAULT '',
  amount REAL DEFAULT 0,
  tax_amount REAL DEFAULT 0,
  payload TEXT DEFAULT '',
  response TEXT DEFAULT '',
  error TEXT DEFAULT '',
  sent_at TEXT,
  created_by TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_tax_invoices_business ON tax_invoices(business_id);

-- سامانه مودیان: کارپوشهٔ شخصی هر کاربر (بر کسب‌وکار اولویت دارد)
CREATE TABLE IF NOT EXISTS user_tax_config (
  user_id TEXT PRIMARY KEY,
  business_id TEXT,
  memory_id TEXT DEFAULT '',
  economic_code TEXT DEFAULT '',
  client_id TEXT DEFAULT '',
  private_key TEXT DEFAULT '',
  certificate TEXT DEFAULT '',
  mode TEXT DEFAULT 'production',
  endpoint TEXT DEFAULT '',
  auto_send INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  updated_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_invoices_business ON invoices(business_id);
CREATE INDEX IF NOT EXISTS idx_tax_invoice_ref ON tax_invoices(invoice_id);
CREATE INDEX IF NOT EXISTS idx_user_tax_business ON user_tax_config(business_id);
CREATE INDEX IF NOT EXISTS idx_items_invoice ON invoice_items(invoice_id);
CREATE INDEX IF NOT EXISTS idx_products_business ON products(business_id);
`)

// مهاجرت سبک برای پایگاه‌داده‌های قبلی: ستون کاربر در ارسال‌های مودیان
function ensureColumn(table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all()
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`)
}
ensureColumn('tax_invoices', 'user_id', "user_id TEXT DEFAULT ''")
ensureColumn('tax_config', 'active', 'active INTEGER DEFAULT 1')
ensureColumn('tax_config', 'certificate', "certificate TEXT DEFAULT ''")
ensureColumn('user_tax_config', 'certificate', "certificate TEXT DEFAULT ''")
ensureColumn('users', 'email', "email TEXT DEFAULT ''")

/* ------------------------- اولین اجرا: کاربر واقعی ------------------------- */

const DEFAULT_SETTINGS = {
  siteName: 'سینا فاکتور',
  tagline: 'فروش، انبار و حسابداری یکپارچه',
  supportPhone: '',
  defaultTaxRate: 9,
  invoicePrefix: 'INV',
  currency: 'تومان',
  allowSignup: true,
  maintenance: false,
  salesTarget: 1_200_000_000,
}

function seedDefaultSettings() {
  const insert = db.prepare('INSERT OR IGNORE INTO settings(key, value) VALUES(?, ?)')
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) insert.run(key, JSON.stringify(value))
}

function randomPassword(length = 12) {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from(crypto.randomBytes(length))
    .map((b) => alphabet[b % alphabet.length])
    .join('')
}

/**
 * نخستین ادمین واقعی را می‌سازد و یک کسب‌وکار پیش‌فرض می‌دهد تا نصب تازه
 * از همان لحظهٔ اول قابل استفاده باشد. اطلاعات ورود در data/first-login.txt می‌آید.
 */
function createFirstAdmin() {
  const name = String(process.env.SINA_ADMIN_NAME || 'سینا کالجی').trim()
  const username = String(process.env.SINA_ADMIN_USERNAME || 'sinakaleji').trim()
  const mobile = String(process.env.SINA_ADMIN_MOBILE || '09117444694').trim()
  const email = String(process.env.SINA_ADMIN_EMAIL || 'sinakaleji@gmail.com').trim()
  const password =
    process.env.SINA_ADMIN_PASSWORD || (process.env.SINA_ADMIN_RANDOM === '1' ? randomPassword() : 'Sina4694')
  const id = `usr_${crypto.randomBytes(6).toString('hex')}`
  const now = new Date().toISOString()

  let business = db.prepare('SELECT id FROM businesses ORDER BY created_at LIMIT 1').get()
  if (!business) {
    const businessId = `bus_${crypto.randomBytes(6).toString('hex')}`
    db.prepare(
      `INSERT INTO businesses(id,name,owner,phone,email,address,economic_code,plan,active,color,invoice_prefix,tax_rate,created_at)
       VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      businessId,
      String(process.env.SINA_BUSINESS_NAME || 'کسب‌وکار من').trim(),
      name,
      mobile,
      email,
      '',
      '',
      'pro',
      1,
      '#4f46e5',
      'INV',
      9,
      now,
    )
    business = { id: businessId }
  }

  db.prepare(
    `INSERT INTO users(id,name,mobile,email,username,password_hash,role,business_id,active,note,created_at,last_login)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(id, name, mobile, email, username, bcrypt.hashSync(password, 10), 'superadmin', business.id, 1, 'ادمین کل — رمز اولیه را تغییر دهید', now, null)

  const lines = [
    'سینا فاکتور — اطلاعات ورود اولیه',
    '',
    `نام: ${name}`,
    `نام کاربری: ${username}`,
    `ایمیل: ${email}`,
    `شماره موبایل: ${mobile}`,
    `رمز عبور: ${password}`,
    '',
    'پس از اولین ورود، از صفحهٔ تنظیمات رمز را تغییر دهید.',
    'این فایل را پس از ذخیرهٔ رمز حذف کنید.',
  ]
  try {
    fs.writeFileSync(path.join(DATA_DIR, 'first-login.txt'), lines.join('\n'), { mode: 0o600 })
  } catch {
    /* ignore */
  }

  console.log('')
  console.log('  ┌─────────────────────────────────────────────┐')
  console.log('  │           اطلاعات ورود اولیه                │')
  console.log('  └─────────────────────────────────────────────┘')
  console.log(`  نام کاربری: ${username}`)
  console.log(`  ایمیل:      ${email}`)
  console.log(`  رمز عبور:   ${password}`)
  console.log(`  ذخیره شد در: ${path.join(DATA_DIR, 'first-login.txt')}`)
  if (!process.env.SINA_ADMIN_RANDOM) console.log('  (برای رمز تصادفی، SINA_ADMIN_RANDOM=1 را تنظیم کنید)')
  console.log('')

  return { username, mobile, email, password }
}

const count = db.prepare('SELECT COUNT(*) AS c FROM users').get()

if (!count || Number(count.c) === 0) {
  if (process.env.SINA_SEED_DEMO === '1') {
    seedDatabase(db)
    console.log('[db] دادهٔ نمونه ساخته شد (SINA_SEED_DEMO=1) — برای محیط واقعی این متغیر را حذف کنید.')
  } else {
    seedDefaultSettings()
    createFirstAdmin()
    console.log('[db] پایگاه‌دادهٔ خالی آماده است:', DB_PATH)
  }
} else {
  seedDefaultSettings()
  if (process.env.SINA_SKIP_SEED === '1') console.log('[db] SINA_SKIP_SEED=1 — دادهٔ نمونه اضافه نشد.')
}

export function all(sql, params = []) {
  return db.prepare(sql).all(...params)
}

export function get(sql, params = []) {
  return db.prepare(sql).get(...params)
}

export function run(sql, params = []) {
  return db.prepare(sql).run(...params)
}

export function camel(row) {
  if (!row) return row
  const out = {}
  for (const [k, v] of Object.entries(row)) {
    out[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = v
  }
  return out
}

export function camelAll(rows) {
  return rows.map(camel)
}

export function getSettings() {
  const rows = all('SELECT key, value FROM settings')
  const out = {}
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value)
    } catch {
      out[r.key] = r.value
    }
  }
  return out
}

export function setSetting(key, value) {
  run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [
    key,
    JSON.stringify(value),
  ])
}

export function logAction(user, action) {
  run('INSERT INTO logs(id, user_id, user_name, action, at) VALUES(?, ?, ?, ?, ?)', [
    'log_' + Math.random().toString(36).slice(2, 10),
    user?.id ?? null,
    user?.name ?? 'سیستم',
    action,
    new Date().toISOString(),
  ])
  run('DELETE FROM logs WHERE id NOT IN (SELECT id FROM logs ORDER BY at DESC LIMIT 500)')
}
