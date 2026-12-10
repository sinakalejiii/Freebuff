const numberFmt = new Intl.NumberFormat('fa-IR')
const shortFmt = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 })

export function num(n: number): string {
  if (!Number.isFinite(n)) return '۰'
  return numberFmt.format(Math.round(n))
}

export function money(n: number): string {
  return `${num(n)} تومان`
}

export function shortMoney(n: number): string {
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${shortFmt.format(n / 1_000_000_000)} میلیارد`
  if (abs >= 1_000_000) return `${shortFmt.format(n / 1_000_000)} میلیون`
  if (abs >= 1_000) return `${shortFmt.format(n / 1_000)} هزار`
  return num(n)
}

export function faPercent(n: number): string {
  return `${shortFmt.format(n)}٪`
}

export function toFaDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

export function isoDate(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10)
}

export function daysFromNow(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return isoDate(d)
}

export function jalali(iso: string): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function jalaliShort(iso: string): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function jalaliMonth(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', { month: 'long' }).format(new Date(iso))
  } catch {
    return iso
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-3)}`
}

export function invoiceTotals(inv: {
  items: { qty: number; price: number; discount: number }[]
  discount: number
  taxRate: number
}) {
  const subtotal = inv.items.reduce((s, i) => s + i.qty * i.price - i.discount, 0)
  const afterDiscount = Math.max(0, subtotal - inv.discount)
  const tax = Math.round((afterDiscount * inv.taxRate) / 100)
  return { subtotal, afterDiscount, tax, total: afterDiscount + tax }
}

export function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, '')
}

export function relativeLogin(iso: string | null): string {
  if (!iso) return 'بدون ورود'
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'همین حالا'
  if (min < 60) return `${toFaDigits(min)} دقیقه پیش`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${toFaDigits(hr)} ساعت پیش`
  const day = Math.floor(hr / 24)
  if (day < 30) return `${toFaDigits(day)} روز پیش`
  return jalaliShort(iso)
}
