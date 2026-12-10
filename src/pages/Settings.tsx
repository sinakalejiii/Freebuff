import { useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Button, Card, CardHeader, Field, PageHeader, Select } from '../components/ui'
import { Icon } from '../components/icons'
import { toFaDigits } from '../lib/format'
import { api, downloadFile, exportAllExcel } from '../lib/api'
import { PLAN_LABEL, ROLE_LABEL, type Plan } from '../lib/types'

export default function Settings() {
  const { data, user, isSuperAdmin, settings, saveBusiness, updateSettings } = useStore()
  const { business, businessId } = useBusiness()
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' })
  const [pwdMsg, setPwdMsg] = useState('')
  const [pwdErr, setPwdErr] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)

  const [form, setForm] = useState({
    name: business?.name ?? '',
    owner: business?.owner ?? '',
    phone: business?.phone ?? '',
    email: business?.email ?? '',
    address: business?.address ?? '',
    economicCode: business?.economicCode ?? '',
    invoicePrefix: business?.invoicePrefix ?? 'INV',
    taxRate: business?.taxRate ?? 9,
    plan: business?.plan ?? ('pro' as Plan),
  })

  const [platform, setPlatform] = useState({
    siteName: settings.siteName,
    tagline: settings.tagline,
    supportPhone: settings.supportPhone,
    defaultTaxRate: settings.defaultTaxRate,
    salesTarget: settings.salesTarget,
  })

  async function saveProfile() {
    setError('')
    const res = await saveBusiness({ ...form, businessId }, businessId)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setSaved('profile')
    window.setTimeout(() => setSaved(''), 2500)
  }

  async function changePassword() {
    setPwdErr('')
    setPwdMsg('')
    if (!pwd.current || !pwd.next) {
      setPwdErr('رمز فعلی و رمز جدید را وارد کنید.')
      return
    }
    if (pwd.next.length < 6) {
      setPwdErr('رمز جدید باید حداقل ۶ کاراکتر باشد.')
      return
    }
    if (pwd.next !== pwd.confirm) {
      setPwdErr('تکرار رمز جدید مطابقت ندارد.')
      return
    }
    setPwdBusy(true)
    const res = await api.post<{ ok: true }>('/api/auth/change-password', { currentPassword: pwd.current, newPassword: pwd.next })
    setPwdBusy(false)
    if (!res.ok) {
      setPwdErr(res.error ?? 'تغییر رمز ناموفق بود.')
      return
    }
    setPwd({ current: '', next: '', confirm: '' })
    setPwdMsg('رمز عبور با موفقیت تغییر کرد.')
    window.setTimeout(() => setPwdMsg(''), 3000)
  }

  async function savePlatform() {
    setError('')
    const res = await updateSettings(platform)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setSaved('platform')
    window.setTimeout(() => setSaved(''), 2500)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="تنظیمات"
        subtitle={isSuperAdmin ? 'اطلاعات کسب‌وکار انتخاب‌شده و تنظیمات عمومی پلتفرم.' : 'اطلاعات هویتی و پیش‌فرض‌های فاکتور کسب‌وکار.'}
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportAllExcel()}>
              پشتیبان اکسل
            </Button>
            <Button size="sm" icon="check" onClick={saveProfile}>
              ذخیره تغییرات
            </Button>
          </>
        }
      />

      {error && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}
      {saved && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-[12px] text-emerald-700 ring-1 ring-emerald-100">
          <Icon name="check" size={16} /> تغییرات با موفقیت ذخیره شد.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="پروفایل کسب‌وکار" subtitle="این اطلاعات روی فاکتورها چاپ می‌شود." icon="store" />
            <div className="grid gap-3.5 p-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="نام کسب‌وکار">
                  <input
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                  />
                </Field>
              </div>
              <Field label="مالک / مدیر">
                <input
                  value={form.owner}
                  onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="تلفن">
                <input
                  dir="ltr"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="ایمیل">
                <input
                  dir="ltr"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="کد اقتصادی">
                <input
                  dir="ltr"
                  value={form.economicCode}
                  onChange={(e) => setForm({ ...form, economicCode: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="آدرس">
                  <textarea
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className="min-h-[70px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
              </div>
              <Field label="پیش‌شماره فاکتور" hint="مثلاً INV → INV-1025">
                <input
                  dir="ltr"
                  value={form.invoicePrefix}
                  onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="نرخ مالیات پیش‌فرض (٪)">
                <input
                  type="number"
                  value={form.taxRate}
                  onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              {isSuperAdmin && (
                <Field label="پلن اشتراک">
                  <Select value={form.plan} onChange={(e) => setForm({ ...form, plan: e.target.value as Plan })}>
                    {(Object.keys(PLAN_LABEL) as Plan[]).map((p) => (
                      <option key={p} value={p}>
                        {PLAN_LABEL[p]}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
            <div className="flex justify-end border-t border-slate-100 px-4 py-3">
              <Button size="sm" icon="check" onClick={saveProfile}>
                ذخیره پروفایل
              </Button>
            </div>
          </Card>

          {isSuperAdmin && (
            <Card>
              <CardHeader title="تنظیمات عمومی پلتفرم" subtitle="این مقادیر برای همه کسب‌وکارها اعمال می‌شود." icon="settings" />
              <div className="grid gap-3.5 p-4 sm:grid-cols-2">
                <Field label="نام پلتفرم">
                  <input
                    value={platform.siteName}
                    onChange={(e) => setPlatform({ ...platform, siteName: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
                <Field label="شعار">
                  <input
                    value={platform.tagline}
                    onChange={(e) => setPlatform({ ...platform, tagline: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
                <Field label="تلفن پشتیبانی">
                  <input
                    dir="ltr"
                    value={platform.supportPhone}
                    onChange={(e) => setPlatform({ ...platform, supportPhone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
                <Field label="نرخ مالیات پیش‌فرض (٪)">
                  <input
                    type="number"
                    value={platform.defaultTaxRate}
                    onChange={(e) => setPlatform({ ...platform, defaultTaxRate: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
                <Field label="هدف فروش ماهانه (تومان)" hint="در داشبورد برای نوار پیشرفت استفاده می‌شود.">
                  <input
                    type="number"
                    value={platform.salesTarget}
                    onChange={(e) => setPlatform({ ...platform, salesTarget: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                </Field>
              </div>
              <div className="flex justify-end border-t border-slate-100 px-4 py-3">
                <Button size="sm" icon="check" onClick={savePlatform}>
                  ذخیره تنظیمات عمومی
                </Button>
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="حساب کاربری" icon="shield" />
            <div className="space-y-3 p-4 text-[12px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">نام</span>
                <span className="font-medium text-slate-700">{user?.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">نقش</span>
                <span className="font-medium text-slate-700">{user ? ROLE_LABEL[user.role] : '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">موبایل</span>
                <span className="font-medium text-slate-700" dir="ltr">
                  {user ? toFaDigits(user.mobile) : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">کسب‌وکار فعال</span>
                <span className="font-medium text-slate-700">{business?.name ?? '—'}</span>
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="رمز عبور" icon="shield" />
            <div className="space-y-3 p-4">
              {pwdErr && <div className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700 ring-1 ring-rose-100">{pwdErr}</div>}
              {pwdMsg && <div className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] text-emerald-700 ring-1 ring-emerald-100">{pwdMsg}</div>}
              <Field label="رمز فعلی">
                <input
                  type="password"
                  value={pwd.current}
                  onChange={(e) => setPwd({ ...pwd, current: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="رمز جدید">
                <input
                  type="password"
                  value={pwd.next}
                  onChange={(e) => setPwd({ ...pwd, next: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Field label="تکرار رمز جدید">
                <input
                  type="password"
                  value={pwd.confirm}
                  onChange={(e) => setPwd({ ...pwd, confirm: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                />
              </Field>
              <Button size="sm" icon="check" onClick={changePassword} disabled={pwdBusy}>
                {pwdBusy ? 'در حال ذخیره…' : 'تغییر رمز'}
              </Button>
            </div>
          </Card>

          <Card>
            <CardHeader title="پایگاه داده" icon="info" />
            <div className="space-y-2.5 p-4 text-[11px]">
              {[
                ['کاربران', data.users.length],
                ['طرف حساب‌ها', data.contacts.length],
                ['کالاها', data.products.length],
                ['فاکتورها', data.invoices.length],
                ['حساب‌ها', data.accounts.length],
                ['چک‌ها', data.checks.length],
              ].map(([label, count]) => (
                <div key={label as string} className="flex items-center justify-between">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-semibold text-slate-700">{toFaDigits(count as number)}</span>
                </div>
              ))}
              <div className="mt-2 flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                <Button size="sm" variant="outline" icon="download" onClick={() => downloadFile('/api/backup/db', 'sinafactor-backup.db')}>
                  دانلود پشتیبان DB
                </Button>
              </div>
              <p className="mt-2 text-[10px] leading-5 text-slate-400">
                داده‌ها در پایگاه‌داده SQLite روی سرور ذخیره می‌شوند. برای پشتیبان‌گیری کامل از خروجی DB یا اکسل استفاده کنید.
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
