import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import { DATA_DIR, get } from './db.js'

function loadSecret() {
  if (process.env.SINA_SECRET) return process.env.SINA_SECRET
  const file = path.join(DATA_DIR, '.jwt-secret')
  try {
    const existing = fs.readFileSync(file, 'utf8').trim()
    if (existing.length > 20) return existing
  } catch {
    /* create below */
  }
  const secret = crypto.randomBytes(48).toString('hex')
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(file, secret, { mode: 0o600 })
  return secret
}

const SECRET = loadSecret()

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, SECRET, { expiresIn: '7d' })
}

export function readToken(token) {
  try {
    return jwt.verify(token, SECRET)
  } catch {
    return null
  }
}

/** Express middleware: attaches req.user (fresh from DB) or answers 401. */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || ''
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : ''
  const token = bearer || (typeof req.query.token === 'string' ? req.query.token : '')
  const payload = token ? readToken(token) : null
  if (!payload) return res.status(401).json({ error: 'برای دسترسی باید وارد شوید.' })

  const row = get('SELECT * FROM users WHERE id = ?', [payload.sub])
  if (!row) return res.status(401).json({ error: 'حساب کاربری یافت نشد.' })
  if (!Number(row.active)) return res.status(403).json({ error: 'حساب کاربری شما غیرفعال است.' })
  req.user = row
  next()
}

export const isSuper = (user) => user?.role === 'superadmin'

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'ورود لازم است.' })
    if (req.user.role === 'superadmin' || roles.includes(req.user.role)) return next()
    return res.status(403).json({ error: 'دسترسی به این عملیات برای نقش شما مجاز نیست.' })
  }
}
