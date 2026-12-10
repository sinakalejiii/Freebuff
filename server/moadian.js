import crypto from 'node:crypto'

/**
 * سامانه مودیان — اتصال واقعی به وب‌سرویس جمع‌آوری اطلاعات نسخهٔ ۲.
 *
 * مستند مرجع: «دستورالعمل فنی اتصال به سامانه مودیان» — RC_TICS.IS_v1.4
 * (سازمان امور مالیاتی، بهمن ۱۴۰۳)
 *
 * جریان کار مطابق مستند:
 *  ۱) GET  {base}/requestsmanager/api/v2/nonce?timeToLive=60
 *  ۲) ساخت توکن JWS با گواهی امضا و کلید خصوصی مودی (payload: nonce + clientId)
 *  ۳) همان توکن یک‌بارمصرف در Authorization: Bearer برای درخواست بعدی
 *  ۴) GET  .../server-information → کلید عمومی رمزگذاری سازمان و شناسهٔ کلید
 *  ۵) امضای JSON صورتحساب با JWS و رمزگذاری آن با JWE (RSA-OAEP-256 + A256GCM)
 *  ۶) POST .../invoice با بدنهٔ [{ payload, header: { requestTraceId, fiscalId } }]
 *
 * هر دو محیط (عملیاتی و آزمایشی) واقعی هستند و به سرور سازمان وصل می‌شوند؛
 * هیچ شبیه‌سازی آفلاینی در این ماژول وجود ندارد.
 */

export const MOADIAN_STATUS = {
  draft: 'پیش‌نویس',
  sent: 'ارسال‌شده',
  accepted: 'تأییدشده',
  rejected: 'ردشده',
  failed: 'خطای ارسال',
  canceled: 'باطل‌شده',
  corrected: 'اصلاح‌شده',
}

export const INVOICE_KIND = {
  normal: 'صورتحساب عادی',
  corrective: 'صورتحساب اصلاحی',
  cancel: 'صورتحساب ابطالی',
  return: 'برگشت از فروش',
}

export const INVOICE_TYPE = {
  type1: 'نوع اول — فاکتور رسمی',
  type2: 'نوع دوم — بدون اطلاعات الزامی خریدار',
  type3: 'نوع سوم — رسید کارتخوان / درگاه پرداخت',
}

/** نوع صورتحساب در سرآمد (inty) مطابق شناسنامهٔ فیلدهای سازمان. */
const INTY = { normal: 1, corrective: 2, cancel: 3, return: 4 }

export const DEFAULT_ENDPOINTS = {
  sandbox: 'https://sandboxrc.tax.gov.ir',
  production: 'https://tp.tax.gov.ir',
}

/** تنظیمات سراسری اتصال که ادمین کل در پنل تعیین می‌کند. */
export const DEFAULT_API = {
  enabled: true,
  defaultMode: 'production',
  sandboxUrl: DEFAULT_ENDPOINTS.sandbox,
  productionUrl: DEFAULT_ENDPOINTS.production,
  apiPrefix: '/requestsmanager/api/v2',
  timeoutMs: 20000,
}

export function normalizeApi(raw = {}) {
  const mode = raw.defaultMode === 'sandbox' ? 'sandbox' : 'production'
  return {
    enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
    defaultMode: mode,
    sandboxUrl: String(raw.sandboxUrl || DEFAULT_API.sandboxUrl),
    productionUrl: String(raw.productionUrl || DEFAULT_API.productionUrl),
    apiPrefix: String(raw.apiPrefix || DEFAULT_API.apiPrefix),
    timeoutMs: Math.min(120000, Math.max(3000, Number(raw.timeoutMs) || DEFAULT_API.timeoutMs)),
  }
}

const jalaliFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Tehran',
})

/** تاریخ میلادی ISO را به تاریخ شمسی تبدیل می‌کند. */
export function toJalali(isoDate) {
  const date = isoDate ? new Date(isoDate) : new Date()
  const safe = Number.isNaN(date.getTime()) ? new Date() : date
  const parts = jalaliFormatter.formatToParts(safe)
  const value = (type) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { y: value('year'), m: value('month'), d: value('day') }
}

export function jalaliString(isoDate) {
  const { y, m, d } = toJalali(isoDate)
  return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`
}

/**
 * الگوریتم Verhoeff — همان روشی که سازمان برای رقم کنترلی
 * شمارهٔ منحصربه‌فرد مالیاتی اعلام کرده است.
 */
const V_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
const V_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]
const V_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]

export function verhoeffDigit(digits) {
  // مطابق الگوریتم رسمی: یک صفر به انتها اضافه می‌شود و رقم کنترل از V_INV خوانده می‌شود.
  const values = `${String(digits).replace(/\D/g, '')}0`.split('').map(Number)
  let c = 0
  for (let i = values.length - 1, j = 0; i >= 0; i -= 1, j += 1) {
    c = V_D[c][V_P[j % 8][values[i]]]
  }
  return V_INV[c]
}

function clientIdToNumber(clientId) {
  let out = ''
  for (const ch of String(clientId).toUpperCase()) {
    if (/\d/.test(ch)) out += ch
    else if (ch >= 'A' && ch <= 'Z') out += String(ch.charCodeAt(0))
  }
  return out
}

/**
 * شمارهٔ منحصربه‌فرد مالیاتی ۲۲ کاراکتری مطابق الگوریتم رسمی:
 *  ۶ کاراکتر شناسهٔ حافظه (clientId)
 *  + ۵ کاراکتر هگز روزهای گذشته از مبدأ (Unix epoch / 86400)
 *  + ۱۰ کاراکتر هگز سریال داخلی
 *  + ۱ رقم کنترلی Verhoeff روی نمایش دهدهی سه بخش قبل
 */
export function buildTaxId({ memoryId, dateISO, serial }) {
  const clientId = String(memoryId || '').toUpperCase().replace(/[^0-9A-Z]/g, '').padStart(6, '0').slice(-6)
  const date = dateISO ? new Date(dateISO) : new Date()
  const safe = Number.isNaN(date.getTime()) ? new Date() : date
  const days = Math.floor(safe.getTime() / 86_400_000)
  const serialNumber = Math.abs(Number(serial) || 1)
  const decimal = `${clientIdToNumber(clientId)}${String(days).padStart(6, '0')}${String(serialNumber).padStart(12, '0')}`
  const check = verhoeffDigit(decimal)
  return `${clientId}${days.toString(16).toUpperCase().padStart(5, '0')}${serialNumber
    .toString(16)
    .toUpperCase()
    .padStart(10, '0')}${check}`
}

export function normalizeConfig(row = {}) {
  return {
    businessId: row.business_id ?? row.businessId ?? '',
    memoryId: String(row.memory_id ?? row.memoryId ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6),
    economicCode: String(row.economic_code ?? row.economicCode ?? '').replace(/\D/g, '').slice(0, 14),
    clientId: String(row.client_id ?? row.clientId ?? '').trim(),
    privateKey: String(row.private_key ?? row.privateKey ?? ''),
    certificate: String(row.certificate ?? row.cert ?? ''),
    mode: (row.mode ?? 'production') === 'sandbox' ? 'sandbox' : 'production',
    endpoint: String(row.endpoint ?? ''),
    autoSend: Boolean(row.auto_send ?? row.autoSend ?? false),
    updatedAt: row.updated_at ?? row.updatedAt ?? '',
  }
}

export function publicConfig(config) {
  return {
    businessId: config.businessId,
    memoryId: config.memoryId,
    economicCode: config.economicCode,
    clientId: config.clientId,
    mode: config.mode,
    endpoint: config.endpoint,
    autoSend: config.autoSend,
    updatedAt: config.updatedAt,
    hasPrivateKey: Boolean(config.privateKey),
    hasCertificate: Boolean(config.certificate),
    privateKeyMasked: config.privateKey ? '••••••••••••••••' : '',
    ready: validateConfig(config).length === 0,
  }
}

/** شناسهٔ ارسال‌کننده در توکن JWS؛ مطابق مستند همان شناسهٔ حافظه است. */
export function fiscalIdOf(config) {
  return (config.clientId || config.memoryId || '').toUpperCase()
}

export function validateConfig(config) {
  const errors = []
  if (!/^[0-9A-Z]{6}$/.test(config.memoryId)) errors.push('شناسهٔ حافظهٔ مالیاتی باید ۶ کاراکتر (حرف و رقم) باشد.')
  if (!/^\d{11}$|^\d{14}$/.test(config.economicCode)) errors.push('شناسهٔ مالیاتی مودی (tins) باید ۱۱ یا ۱۴ رقم باشد.')
  if (!config.privateKey.includes('PRIVATE KEY')) errors.push('کلید خصوصی باید در قالب PEM باشد.')
  if (!config.certificate.includes('CERTIFICATE')) errors.push('گواهی امضای الکترونیکی باید در قالب PEM باشد.')
  return errors
}

function cleanCertificate(cert) {
  return String(cert || '')
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/[\r\n\s]/g, '')
}

function certificateMatchesKey(privateKey, certificate) {
  try {
    const cert = new crypto.X509Certificate(certificate)
    const fromCert = cert.publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
    const pub = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).toString('base64')
    return fromCert === pub
  } catch {
    return false
  }
}

const UNIT_CODE = {
  عدد: '1627',
  دستگاه: '1627',
  کیلوگرم: '1630',
  گرم: '1631',
  لیتر: '1638',
  متر: '1632',
  کارتن: '1633',
  بسته: '1634',
  کیسه: '1635',
}

const round = (n) => Math.round(Number(n) || 0)

/** ساخت بدنهٔ صورتحساب الکترونیکی مطابق شناسنامهٔ فیلدها و نمونهٔ مستند. */
export function buildInvoicePayload({ invoice, items, contact, business, config, kind = 'normal', referenceTaxId = '', invoiceType = 'type1' }) {
  const inty = INTY[kind] ?? 1
  const typeIndex = invoiceType === 'type2' ? 2 : invoiceType === 'type3' ? 3 : 1
  const when = invoice.date ? new Date(invoice.date) : new Date()
  const stamp = Number.isNaN(when.getTime()) ? Date.now() : when.getTime()
  const createdAt = Number.isNaN(new Date(invoice.created_at ?? invoice.createdAt ?? '').getTime())
    ? Date.now()
    : new Date(invoice.created_at ?? invoice.createdAt).getTime()

  const body = items.map((item) => {
    const quantity = Number(item.qty ?? 0)
    const fee = Number(item.price ?? 0)
    const discount = Number(item.discount ?? 0)
    const prdis = round(quantity * fee)
    const adis = Math.max(0, round(prdis - discount))
    const vra = Number(invoice.tax_rate ?? invoice.taxRate ?? 0)
    const vam = round((adis * vra) / 100)
    return {
      sstid: String(item.sku || item.product_id || item.productId || '').slice(0, 15) || String(item.name || '').slice(0, 15),
      sstt: item.name ?? '',
      mu: UNIT_CODE[item.unit] ?? '1627',
      am: quantity,
      fee,
      prdis,
      dis: discount,
      adis,
      vra,
      vam,
      tsstam: adis + vam,
    }
  })

  const tprdis = body.reduce((sum, row) => sum + row.prdis, 0)
  const tdis = round(invoice.discount ?? 0)
  const tadis = Math.max(0, tprdis - tdis)
  const tvam = body.reduce((sum, row) => sum + row.vam, 0)
  const tbill = tadis + tvam

  const buyerTaxId = String(contact?.tax_id ?? '').replace(/\D/g, '')
  const header = {
    taxid: buildTaxId({ memoryId: config.memoryId, dateISO: when, serial: Number(String(invoice.number).replace(/\D/g, '')) || 1 }),
    indatim: stamp,
    indati2m: createdAt,
    inty,
    inno: String(invoice.number).replace(/\D/g, '') || String(invoice.number),
    irtaxid: referenceTaxId || null,
    inp: 1,
    ins: 1,
    tins: config.economicCode,
    tob: buyerTaxId.length === 11 ? 1 : 2,
    bid: buyerTaxId || null,
    tinb: buyerTaxId || null,
    tprdis,
    tdis,
    tadis,
    tvam,
    todam: 0,
    tbill,
    setm: invoice.status === 'paid' ? 1 : 2,
  }

  // نوع دوم/سوم اطلاعات الزامی خریدار را ندارد؛ فیلدهای خریدار حذف می‌شوند.
  if (typeIndex !== 1) {
    header.bid = null
    header.tinb = null
  }

  return {
    header,
    body,
    payments: [],
    total: { subtotal: tprdis, discount: tdis, tax: tvam, total: tbill, taxRate: Number(invoice.tax_rate ?? invoice.taxRate ?? 0) },
    meta: {
      generatedAt: new Date().toISOString(),
      app: 'Sina Factor 2.0',
      env: config.mode,
      invoiceType,
      sellerName: business?.name ?? '',
      buyerName: contact?.name ?? '',
    },
  }
}

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function signatureTime() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/**
 * ساخت JWS (RFC 7515) با گواهی امضا.
 * payload می‌تواند شیء (برای توکن) یا رشتهٔ JSON (برای صورتحساب) باشد.
 */
export function signJws(payload, { privateKey, certificate }) {
  const header = {
    alg: 'RS256',
    x5c: [cleanCertificate(certificate)],
    sigT: signatureTime(),
    crit: ['sigT'],
  }
  const encodedHeader = base64url(JSON.stringify(header))
  const encodedPayload = base64url(typeof payload === 'string' ? payload : JSON.stringify(payload))
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const signature = crypto.createSign('RSA-SHA256').update(signingInput, 'utf8').sign(privateKey, 'base64')
  return `${signingInput}.${signature.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

function apiBase(config, api) {
  const fallback = config.mode === 'sandbox' ? api.sandboxUrl : api.productionUrl
  return String(config.endpoint || fallback || DEFAULT_ENDPOINTS[config.mode]).replace(/\/+$/, '')
}

function apiUrl(config, api, path) {
  const prefix = `/${String(api.apiPrefix || DEFAULT_API.apiPrefix).replace(/^\/+|\/+$/g, '')}`
  return `${apiBase(config, api)}${prefix}${path}`
}

async function readJson(res) {
  const text = await res.text()
  try {
    return { json: text ? JSON.parse(text) : {}, text }
  } catch {
    return { json: {}, text }
  }
}

function timeoutSignal(ms) {
  return AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined
}

async function requestJson(url, { token, method = 'GET', body, timeoutMs = DEFAULT_API.timeoutMs }) {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: '*/*',
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: timeoutSignal(timeoutMs),
  })
  const { json, text } = await readJson(res)
  return { ok: res.ok, status: res.status, json, text }
}

/** دریافت توکن یک‌بارمصرف: nonce → JWS. */
export async function getToken(config, api = DEFAULT_API) {
  const nonceRes = await fetch(apiUrl(config, api, '/nonce?timeToLive=60'), {
    method: 'GET',
    headers: { Accept: '*/*' },
    signal: timeoutSignal(api.timeoutMs),
  })
  const { json, text } = await readJson(nonceRes)
  const nonce = json?.nonce
  if (!nonceRes.ok || !nonce) {
    throw new Error(`دریافت nonce ناموفق بود (${nonceRes.status}): ${String(json?.message ?? text).slice(0, 200)}`)
  }
  return signJws({ nonce: String(nonce), clientId: fiscalIdOf(config) }, config)
}

/** اطلاعات سرور: زمان سرور و کلید عمومی رمزگذاری سازمان. */
export async function getServerInfo(config, api = DEFAULT_API) {
  const token = await getToken(config, api)
  const result = await requestJson(apiUrl(config, api, '/server-information'), { token, timeoutMs: api.timeoutMs })
  if (!result.ok) throw new Error(`دریافت اطلاعات سرور ناموفق بود (${result.status}): ${String(result.json?.message ?? result.text).slice(0, 200)}`)
  const keys = Array.isArray(result.json?.publicKeys) ? result.json.publicKeys : []
  const key = keys.find((k) => Number(k.purpose) === 1) ?? keys[0]
  if (!key?.key || !key?.id) throw new Error('سرور کلید عمومی رمزگذاری برنگرداند.')
  return { serverTime: result.json?.serverTime ?? null, keyId: String(key.id), publicKey: String(key.key) }
}

function jweEncrypt(plaintext, publicKeyBase64, keyId) {
  const publicKey = crypto.createPublicKey({ key: Buffer.from(publicKeyBase64, 'base64'), format: 'der', type: 'spki' })
  const protectedHeader = base64url(JSON.stringify({ alg: 'RSA-OAEP-256', enc: 'A256GCM', kid: keyId }))
  const cek = crypto.randomBytes(32)
  const iv = crypto.randomBytes(12)
  const encryptedKey = crypto.publicEncrypt(
    { key: publicKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    cek,
  )
  const cipher = crypto.createCipheriv('aes-256-gcm', cek, iv, { authTagLength: 16 })
  cipher.setAAD(Buffer.from(protectedHeader, 'ascii'))
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [
    protectedHeader,
    encryptedKey.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    iv.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    ciphertext.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    tag.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  ].join('.')
}

/**
 * تست اتصال واقعی: توکن می‌گیرد و اطلاعات سرور را می‌خواند.
 * هیچ درخواستی به سازمان ارسال نمی‌شود جز همین دو فراخوانی مجاز.
 */
export async function testConnection(config, api = DEFAULT_API) {
  if (!api.enabled) return { ok: false, mode: config.mode, message: 'اتصال سامانهٔ مودیان توسط ادمین کل غیرفعال شده است.' }
  const errors = validateConfig(config)
  if (errors.length) return { ok: false, mode: config.mode, message: errors.join(' ') }
  if (!certificateMatchesKey(config.privateKey, config.certificate)) {
    return { ok: false, mode: config.mode, message: 'کلید خصوصی با گواهی امضا مطابقت ندارد. فایل‌های گواهی و کلید را بررسی کنید.' }
  }
  try {
    const info = await getServerInfo(config, api)
    return {
      ok: true,
      mode: config.mode,
      message: `اتصال به سرویس مالیاتی برقرار شد. شناسهٔ کلید سازمان: ${info.keyId}`,
      serverTime: info.serverTime,
      keyId: info.keyId,
    }
  } catch (error) {
    return { ok: false, mode: config.mode, message: `اتصال ناموفق بود: ${error.message}` }
  }
}

function pickError(json, status) {
  if (!json) return `پاسخ ناموفق (${status})`
  if (typeof json === 'string') return json
  if (json.errorCode || json.errorDetail) return `${json.errorCode ?? ''} ${json.errorDetail ?? ''}`.trim()
  if (json.error) return String(json.error)
  if (json.message) return String(json.message)
  return `پاسخ ناموفق (${status})`
}

/** ارسال صورتحساب: امضای JWS، رمزگذاری JWE و POST به /invoice. */
export async function submitInvoice({ payload, config, api = DEFAULT_API }) {
  if (!api.enabled) {
    return { status: 'failed', taxId: config ? buildTaxId({ memoryId: config.memoryId, dateISO: payload?.header?.indatim, serial: 1 }) : '', referenceId: '', uid: '', response: { error: 'disabled' }, error: 'اتصال سامانهٔ مودیان توسط ادمین کل غیرفعال شده است.' }
  }
  const errors = validateConfig(config)
  if (errors.length) {
    return { status: 'failed', taxId: '', referenceId: '', uid: '', response: { error: errors }, error: errors.join(' ') }
  }
  if (!certificateMatchesKey(config.privateKey, config.certificate)) {
    return { status: 'failed', taxId: '', referenceId: '', uid: '', response: {}, error: 'کلید خصوصی با گواهی امضا مطابقت ندارد.' }
  }

  const taxId = payload?.header?.taxid ?? ''
  try {
    const token = await getToken(config, api)
    const info = await getServerInfo(config, api)
    const signed = signJws(JSON.stringify(payload), config)
    const encrypted = jweEncrypt(signed, info.publicKey, info.keyId)
    const body = [{ payload: encrypted, header: { requestTraceId: crypto.randomUUID(), fiscalId: fiscalIdOf(config) } }]

    const result = await requestJson(apiUrl(config, api, '/invoice'), {
      token,
      method: 'POST',
      body,
      timeoutMs: api.timeoutMs,
    })

    const items = Array.isArray(result.json) ? result.json : []
    const first = items[0] ?? (result.json && typeof result.json === 'object' ? result.json : {})
    const error = first.errorCode || first.errorDetail ? pickError(first, result.status) : ''
    const accepted = result.ok && !error

    return {
      status: accepted ? 'accepted' : result.ok ? 'rejected' : 'failed',
      taxId,
      referenceId: String(first.referenceNumber ?? first.referenceId ?? ''),
      uid: String(first.uid ?? ''),
      response: result.json ?? { text: result.text },
      error: accepted ? '' : error || pickError(first, result.status),
    }
  } catch (error) {
    return { status: 'failed', taxId, referenceId: '', uid: '', response: { error: error.message }, error: error.message }
  }
}

/** استعلام وضعیت صورتحساب‌ها بر اساس شمارهٔ مالیاتی. */
export async function inquiryStatus({ taxIds, config, api = DEFAULT_API }) {
  const ids = (Array.isArray(taxIds) ? taxIds : [taxIds]).filter(Boolean)
  if (!ids.length) return { ok: false, error: 'شمارهٔ مالیاتی برای استعلام وجود ندارد.', items: [] }
  try {
    const token = await getToken(config, api)
    const query = ids.map((id) => `taxIds=${encodeURIComponent(id)}`).join('&')
    const result = await requestJson(apiUrl(config, api, `/inquiry-invoice-status?${query}`), { token, timeoutMs: api.timeoutMs })
    if (!result.ok) return { ok: false, error: pickError(result.json, result.status), items: [] }
    return { ok: true, error: '', items: Array.isArray(result.json) ? result.json : [] }
  } catch (error) {
    return { ok: false, error: error.message, items: [] }
  }
}
