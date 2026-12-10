import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { Icon } from '../components/icons'
import { Button } from '../components/ui'
import { API_BASE } from '../lib/api'

export default function Login() {
  const { login, settings } = useStore()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!identifier.trim() || !password) {
      setError('شماره موبایل/نام کاربری و رمز عبور را وارد کنید.')
      return
    }
    setBusy(true)
    const res = await login(identifier, password)
    setBusy(false)
    if (!res.ok) {
      setError(res.error ?? 'ورود ناموفق بود.')
      return
    }
    navigate('/')
  }

  return (
    <div className="flex min-h-screen bg-white">
      <div className="flex w-full flex-col px-5 py-8 sm:px-10 lg:w-[46%] lg:px-16">
        <div className="flex items-center gap-2.5">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
            <Icon name="invoice" size={22} />
          </span>
          <div>
            <p className="text-base font-extrabold text-slate-900">{settings.siteName}</p>
            <p className="text-[10px] text-slate-400">{settings.tagline}</p>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-extrabold text-slate-900">ورود به حساب کاربری</h1>
          <p className="mt-2 text-[13px] leading-6 text-slate-500">
            برای ورود، شماره موبایل یا نام کاربری و رمز عبور خود را وارد کنید. حساب کاربری توسط مدیر کسب‌وکار یا ادمین کل ساخته می‌شود.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-700">شماره موبایل یا نام کاربری</span>
              <div className="relative">
                <Icon name="users" size={17} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400" />
                <input
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="نام کاربری یا شماره موبایل"
                  dir="ltr"
                  autoComplete="username"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pr-10 pl-3 text-left text-sm text-slate-800 transition placeholder:text-right placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-700">رمز عبور</span>
              <div className="relative">
                <Icon name="lock" size={17} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  dir="ltr"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-3 pr-10 pl-3 text-left text-sm text-slate-800 transition placeholder:text-slate-400 focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                />
              </div>
            </label>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">
                <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-between text-[12px]">
              <label className="flex items-center gap-2 text-slate-500">
                <input type="checkbox" defaultChecked className="h-4 w-4 rounded border-slate-300" />
                مرا به خاطر بسپار
              </label>
              <button type="button" className="font-medium text-brand-600 hover:text-brand-700">
                فراموشی رمز عبور
              </button>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? 'در حال ورود…' : 'ورود به پنل'}
              <Icon name="arrow-start" size={18} />
            </Button>
          </form>

          <div className="mt-8 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] leading-6 text-slate-500 ring-1 ring-slate-200/70">
            <Icon name="info" size={15} className="mt-1 shrink-0 text-slate-400" />
            <span>
              دسترسی کاربران توسط مدیر ساخته می‌شود. اگر رمز عبور خود را فراموش کرده‌اید با مدیر کسب‌وکار یا پشتیبانی
              {settings.supportPhone ? ` (${settings.supportPhone})` : ''} تماس بگیرید.
            </span>
          </div>

          <p className="mt-4 text-[10px] text-slate-400">
            سرور: <span dir="ltr">{API_BASE || window.location.origin}</span>
          </p>
        </div>

        <p className="text-center text-[10px] text-slate-400">با ورود، قوانین و شرایط استفاده {settings.siteName} را می‌پذیرید.</p>
      </div>

      <div className="relative hidden flex-1 overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-slate-900 lg:block">
        <div className="absolute -top-24 -left-24 h-80 w-80 rounded-full bg-brand-500/30 blur-3xl" />
        <div className="absolute right-0 bottom-0 h-96 w-96 rounded-full bg-emerald-400/10 blur-3xl" />
        <div className="relative flex h-full flex-col justify-center px-14 text-white">
          <span className="mb-4 inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium backdrop-blur">
            <Icon name="spark" size={13} /> پلتفرم مدیریت کسب‌وکار برای بازار ایران
          </span>
          <h2 className="max-w-md text-[30px] leading-[1.5] font-extrabold">از فروش تا سود و زیان، همه در یک پنل فارسی</h2>
          <p className="mt-3 max-w-md text-[13px] leading-7 text-white/70">
            فاکتور، انبار، طرف حساب‌ها، حساب‌های بانکی، چک، اقساط و گزارش‌های مدیریتی — با پایگاه‌داده اختصاصی و خروجی اکسل و PDF.
          </p>

          <div className="mt-9 grid max-w-md grid-cols-2 gap-3">
            {[
              { icon: 'invoice' as const, title: 'فاکتور حرفه‌ای', desc: 'A4 و A5، PDF و اکسل' },
              { icon: 'box' as const, title: 'انبار و دسته‌بندی', desc: 'شاخه و زیرشاخه کالا' },
              { icon: 'cheque' as const, title: 'چک و حساب‌ها', desc: 'مدیریت جریان نقدی' },
              { icon: 'chart' as const, title: 'گزارش واقعی', desc: 'بر پایه داده‌های ثبت‌شده' },
            ].map((f) => (
              <div key={f.title} className="rounded-2xl bg-white/10 p-3.5 ring-1 ring-white/10 backdrop-blur">
                <Icon name={f.icon} size={20} className="text-brand-200" />
                <p className="mt-2 text-[12px] font-semibold">{f.title}</p>
                <p className="text-[10px] text-white/60">{f.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex items-center gap-3 rounded-2xl bg-white/10 p-4 ring-1 ring-white/10 backdrop-blur">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400/20 text-emerald-300">
              <Icon name="shield" size={20} />
            </span>
            <div>
              <p className="text-[12px] font-semibold">داده‌ها روی سرور شما</p>
              <p className="text-[10px] text-white/60">SQLite داخلی، بدون ارسال اطلاعات به سرویس بیرونی</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
