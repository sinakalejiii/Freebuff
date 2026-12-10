import { useCallback, useEffect, useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { api, exportExcel } from '../lib/api'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Select,
  TableWrap,
  Tabs,
  Td,
  TextArea,
  TextInput,
  Th,
  Toggle,
  cn,
} from '../components/ui'
import { Icon } from '../components/icons'
import { invoiceTotals, jalaliShort, money, num, toFaDigits } from '../lib/format'
import {
  TAX_INVOICE_TYPE_LABEL,
  TAX_KIND_LABEL,
  TAX_STATUS_LABEL,
  type MoadianSettings,
  type TaxInvoice,
  type TaxStatus,
} from '../lib/types'

const statusTone: Record<TaxStatus, 'green' | 'amber' | 'rose' | 'slate' | 'brand' | 'sky'> = {
  accepted: 'green',
  sent: 'sky',
  rejected: 'rose',
  failed: 'rose',
  canceled: 'slate',
  corrected: 'amber',
  draft: 'slate',
}

type Tab = 'list' | 'settings' | 'guide'

export default function Moadian() {
  const { data, refresh } = useStore()
  const { business, businessId } = useBusiness()
  const [tab, setTab] = useState<Tab>('list')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [detail, setDetail] = useState<TaxInvoice | null>(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [selected, setSelected] = useState<string[]>([])

  const [cfg, setCfg] = useState<MoadianSettings | null>(null)
  const [cfgLoading, setCfgLoading] = useState(false)
  const [form, setForm] = useState({
    memoryId: '',
    economicCode: '',
    clientId: '',
    privateKey: '',
    certificate: '',
    mode: 'production' as 'sandbox' | 'production',
    endpoint: '',
    autoSend: true,
  })

  const loadSettings = useCallback(async () => {
    if (!businessId) return
    setCfgLoading(true)
    const res = await api.get<MoadianSettings>(`/api/moadian/settings?businessId=${encodeURIComponent(businessId)}`)
    if (res.ok && res.data) {
      setCfg(res.data)
      setForm({
        memoryId: res.data.memoryId,
        economicCode: res.data.economicCode,
        clientId: res.data.clientId,
        privateKey: '',
        certificate: '',
        mode: res.data.mode,
        endpoint: res.data.endpoint,
        autoSend: res.data.autoSend,
      })
    }
    setCfgLoading(false)
  }, [businessId])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const rows = useMemo(
    () => data.taxInvoices.filter((t) => t.businessId === businessId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.taxInvoices, businessId],
  )

  const invoices = useMemo(() => data.invoices.filter((i) => i.businessId === businessId), [data.invoices, businessId])

  const sentInvoiceIds = useMemo(
    () => new Set(rows.filter((r) => r.kind === 'normal' && (r.status === 'sent' || r.status === 'accepted')).map((r) => r.invoiceId)),
    [rows],
  )

  const eligible = useMemo(
    () => invoices.filter((i) => i.type !== 'proforma' && i.status !== 'canceled' && !sentInvoiceIds.has(i.id)),
    [invoices, sentInvoiceIds],
  )

  const stats = useMemo(() => {
    const accepted = rows.filter((r) => r.status === 'accepted' || r.kind !== 'normal')
    const salesTax = accepted.filter((r) => r.kind === 'normal').reduce((s, r) => s + Number(r.taxAmount || 0), 0)
    const invoiceTax = invoices.filter((i) => i.type === 'sale' && i.status !== 'canceled').reduce((s, i) => s + invoiceTotals(i).tax, 0)
    const rejected = rows.filter((r) => r.status === 'rejected' || r.status === 'failed').length
    return {
      accepted: rows.filter((r) => r.status === 'accepted').length,
      rejected,
      pending: rows.filter((r) => r.status === 'sent').length,
      salesTax,
      credit: invoiceTax - salesTax,
    }
  }, [rows, invoices])

  async function sendBulk() {
    if (!selected.length) return
    setError('')
    setNotice('')
    setBusy('bulk')
    const res = await api.post<{ total: number; accepted: number; failed: number }>('/api/moadian/invoices/bulk', { invoiceIds: selected })
    setBusy('')
    setSendOpen(false)
    setSelected([])
    if (!res.ok) {
      setError(res.error ?? 'ارسال گروهی ناموفق بود.')
      return
    }
    setNotice(`${toFaDigits(res.data?.accepted ?? 0)} صورتحساب پذیرفته و ${toFaDigits(res.data?.failed ?? 0)} مورد رد شد.`)
    await refresh()
  }

  async function retry(row: TaxInvoice) {
    setError('')
    setNotice('')
    setBusy(row.id)
    const res = await api.post<TaxInvoice>(`/api/moadian/invoices/${row.id}/retry`, {})
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'تلاش دوباره ناموفق بود.')
      return
    }
    if (res.data?.error) setError(`پاسخ سامانه: ${res.data.error}`)
    await refresh()
  }

  async function cancel(row: TaxInvoice) {
    setError('')
    setNotice('')
    setBusy(row.id)
    const res = await api.post<TaxInvoice>(`/api/moadian/invoices/${row.id}/cancel`, {})
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'ابطال ناموفق بود.')
      return
    }
    if (res.data?.error) setError(`پاسخ سامانه: ${res.data.error}`)
    else setNotice(`صورتحساب ${row.invoiceNumber} باطل شد.`)
    await refresh()
  }

  async function saveSettings() {
    setError('')
    setNotice('')
    setBusy('settings')
    const res = await api.put<MoadianSettings>('/api/moadian/settings', { ...form, businessId })
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'ذخیرهٔ تنظیمات ناموفق بود.')
      return
    }
    setNotice('تنظیمات کارپوشه ذخیره شد.')
    await loadSettings()
  }

  async function testConnection() {
    setError('')
    setNotice('')
    setBusy('test')
    const res = await api.post<{ ok: boolean; message: string }>('/api/moadian/test', { businessId })
    setBusy('')
    if (res.ok) setNotice(res.data?.message ?? 'اتصال برقرار است.')
    else setError(res.data?.message ?? res.error ?? 'اتصال ناموفق بود.')
  }

  async function clearMyConfig() {
    setError('')
    setNotice('')
    setBusy('clear')
    const res = await api.put<MoadianSettings>('/api/moadian/settings', { businessId, clear: true })
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'حذف کارپوشهٔ شخصی ناموفق بود.')
      return
    }
    setNotice('کارپوشهٔ شخصی حذف شد؛ کارپوشهٔ کسب‌وکار استفاده می‌شود.')
    await loadSettings()
  }

  const payloadPreview = useMemo(() => {
    if (!detail?.payload) return ''
    try {
      return JSON.stringify(JSON.parse(detail.payload), null, 2)
    } catch {
      return detail.payload
    }
  }, [detail])

  return (
    <div className="space-y-4">
      <PageHeader
        title="سامانه مودیان"
        subtitle="هر کاربر کارپوشهٔ شخصی خود را وارد می‌کند و صورتحساب‌ها را از همان کارپوشه به مالیات ارسال می‌کند."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('tax_invoices', businessId)}>
              اکسل مودیان
            </Button>
            <Button size="sm" icon="invoice" onClick={() => setSendOpen(true)} disabled={!eligible.length}>
              ارسال صورتحساب
            </Button>
          </>
        }
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">
          <Icon name="alert" size={15} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-[12px] text-emerald-700 ring-1 ring-emerald-100">
          <Icon name="check" size={15} className="mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'تأییدشده', value: `${num(stats.accepted)} سند`, tone: 'text-emerald-600' },
          { label: 'در انتظار واکنش', value: `${num(stats.pending)} سند`, tone: 'text-sky-600' },
          { label: 'ردشده / خطا', value: `${num(stats.rejected)} سند`, tone: 'text-rose-600' },
          { label: 'مالیات فروش ثبت‌شده', value: money(stats.salesTax), tone: 'text-brand-600' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={cn('mt-1 text-[13px] font-extrabold sm:text-[15px]', s.tone)}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className={cn('grid h-9 w-9 place-items-center rounded-xl', cfg?.ready ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600')}>
            <Icon name="shield" size={18} />
          </span>
          <div>
            <p className="text-[12px] font-semibold text-slate-800">
              {cfg?.ready
                ? `کارپوشهٔ ${cfg.scope === 'user' ? 'شخصی شما' : business?.name ?? ''} آماده است`
                : 'کارپوشهٔ مودیان هنوز تنظیم نشده است'}
            </p>
            <p className="text-[10px] text-slate-400">
              {cfg?.scope === 'user'
                ? 'کارپوشهٔ شخصی شما — ارسال‌ها با مشخصات همین کارپوشه ثبت می‌شود'
                : cfg?.scope === 'business'
                  ? 'کارپوشهٔ پیش‌فرض کسب‌وکار — می‌توانید کارپوشهٔ شخصی خود را جایگزین کنید'
                  : 'برای ارسال، مشخصات کارپوشهٔ خود را وارد کنید'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={cfg?.scope === 'user' ? 'brand' : 'slate'}>{cfg?.scope === 'user' ? 'کارپوشهٔ شخصی' : 'کارپوشهٔ کسب‌وکار'}</Badge>
          <Badge tone={cfg?.mode === 'production' ? 'green' : 'amber'} dot>
            {cfg?.mode === 'production' ? 'اتصال عملیاتی' : 'حالت آزمایشی'}
          </Badge>
          <Button variant="outline" size="sm" icon="settings" onClick={() => setTab('settings')}>
            کارپوشهٔ من
          </Button>
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'list', label: 'صورتحساب‌های الکترونیکی', count: rows.length },
          { id: 'settings', label: 'کارپوشهٔ من' },
          { id: 'guide', label: 'راهنمای سامانه' },
        ]}
      />

      {tab === 'list' && (
        <Card>
          <CardHeader
            title="وضعیت ارسال‌ها"
            subtitle="هر صورتحساب پس از ارسال، شمارهٔ مالیاتی و شناسهٔ مرجع دریافت می‌کند."
            icon="invoice"
            action={
              <Button variant="outline" size="sm" icon="refresh" onClick={() => refresh()}>
                به‌روزرسانی
              </Button>
            }
          />
          {rows.length === 0 ? (
            <EmptyState
              icon="shield"
              title="هنوز صورتحسابی به سامانه ارسال نشده"
              description="پس از تنظیم کارپوشه، فاکتورهای فروش را انتخاب و به سامانهٔ مودیان ارسال کنید."
              action={
                <Button size="sm" icon="invoice" onClick={() => setSendOpen(true)} disabled={!eligible.length}>
                  انتخاب فاکتور
                </Button>
              }
            />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>شماره فاکتور</Th>
                  <Th>طرف حساب</Th>
                  <Th>نوع عملیات</Th>
                  <Th>مبلغ / مالیات</Th>
                  <Th>شمارهٔ مالیاتی</Th>
                  <Th>وضعیت</Th>
                  <Th>تاریخ</Th>
                  <Th>عملیات</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="transition hover:bg-slate-50/60">
                    <Td className="font-semibold text-slate-800">{r.invoiceNumber}</Td>
                    <Td>
                      <span className="block text-[12px] text-slate-700">{r.buyerName || '—'}</span>
                      <span className="block text-[10px] text-slate-400" dir="ltr">
                        {r.buyerEconomicCode || 'بدون کد اقتصادی'}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone="slate">{TAX_KIND_LABEL[r.kind] ?? r.kind}</Badge>
                    </Td>
                    <Td>
                      <span className="block text-[12px] font-semibold text-slate-800">{money(r.amount)}</span>
                      <span className="block text-[10px] text-slate-400">مالیات: {money(r.taxAmount)}</span>
                    </Td>
                    <Td dir="ltr" className="font-mono text-[11px] text-slate-600">
                      {r.taxId || '—'}
                    </Td>
                    <Td>
                      <Badge tone={statusTone[r.status] ?? 'slate'} dot>
                        {TAX_STATUS_LABEL[r.status] ?? r.status}
                      </Badge>
                    </Td>
                    <Td className="text-[11px] text-slate-500">{jalaliShort(r.sentAt ?? r.createdAt)}</Td>
                    <Td>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => setDetail(r)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                          title="جزئیات و بدنهٔ ارسالی"
                        >
                          <Icon name="eye" size={15} />
                        </button>
                        {(r.status === 'rejected' || r.status === 'failed') && (
                          <button
                            onClick={() => retry(r)}
                            disabled={busy === r.id}
                            className="rounded-lg p-1.5 text-amber-500 transition hover:bg-amber-50 disabled:opacity-50"
                            title="تلاش دوباره"
                          >
                            <Icon name="refresh" size={15} />
                          </button>
                        )}
                        {(r.status === 'accepted' || r.status === 'sent') && (
                          <button
                            onClick={() => cancel(r)}
                            disabled={busy === r.id}
                            className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 disabled:opacity-50"
                            title="ابطال صورتحساب"
                          >
                            <Icon name="trash" size={15} />
                          </button>
                        )}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
          <div className="border-t border-slate-100 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span className="flex items-center gap-1.5">
                <Icon name="info" size={14} className="text-slate-400" />
                اعتبار مالیاتی بر اساس مالیات فروش تأییدشده و خرید تأییدشده در هر دورهٔ سه‌ماهه محاسبه می‌شود.
              </span>
              <span>اعتبار تقریبی دوره: {money(Math.max(0, stats.credit))}</span>
            </div>
          </div>
        </Card>
      )}

      {tab === 'settings' && (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2">
            <CardHeader title="کارپوشهٔ شخصی من" subtitle="این مشخصات فقط برای حساب شما ذخیره می‌شود و بر کارپوشهٔ کسب‌وکار اولویت دارد." icon="shield" />
            <div className="grid gap-3.5 p-4 sm:grid-cols-2">
              <Field label="شناسهٔ حافظهٔ مالیاتی (clientId)" hint="۶ کاراکتر حرف و رقم — مثل A11216. در کارپوشهٔ tp.tax.gov.ir صادر می‌شود." required>
                <TextInput
                  value={form.memoryId}
                  onChange={(e) => setForm({ ...form, memoryId: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6) })}
                  placeholder="A11216"
                  dir="ltr"
                  maxLength={6}
                />
              </Field>
              <Field label="شناسهٔ مالیاتی مودی (tins)" hint="۱۱ یا ۱۴ رقم — همان کد اقتصادی/شناسهٔ ملی در کارپوشه." required>
                <TextInput
                  value={form.economicCode}
                  onChange={(e) => setForm({ ...form, economicCode: e.target.value.replace(/\D/g, '').slice(0, 14) })}
                  placeholder="14003778990"
                  dir="ltr"
                  maxLength={14}
                />
              </Field>
              <Field label="حالت اتصال" hint="برای استفادهٔ واقعی، حالت عملیاتی را انتخاب کنید.">
                <Select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as 'sandbox' | 'production' })}>
                  <option value="production">عملیاتی — ارسال واقعی به سازمان امور مالیاتی</option>
                  <option value="sandbox">آزمایشی — بدون ارسال واقعی (فقط برای تست)</option>
                </Select>
              </Field>
              <Field label="شناسهٔ یکتا (اختیاری)" hint="خالی بگذارید تا همان شناسهٔ حافظه استفاده شود.">
                <TextInput value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value.toUpperCase() })} dir="ltr" placeholder="A11216" />
              </Field>
              <div className="sm:col-span-2">
                <Field label="آدرس سرویس مالیاتی" hint={`خالی بگذارید تا آدرس پیش‌فرض استفاده شود: ${cfg?.defaults?.[form.mode] ?? ''}`}>
                  <TextInput value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} dir="ltr" placeholder="https://tp.tax.gov.ir" />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field
                  label="کلید خصوصی گواهی امضای الکترونیکی"
                  hint={cfg?.hasPrivateKey ? 'کلید ذخیره شده است. برای تغییر، کلید جدید را جای‌گذاری کنید.' : 'فایل private.key یا private.pem دریافتی از مرکز صدور گواهی.'}
                >
                  <TextArea
                    value={form.privateKey}
                    onChange={(e) => setForm({ ...form, privateKey: e.target.value })}
                    dir="ltr"
                    placeholder="-----BEGIN PRIVATE KEY-----"
                    className="min-h-[110px] font-mono text-[11px]"
                  />
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field
                  label="گواهی امضای الکترونیکی (Certificate)"
                  hint={cfg?.hasCertificate ? 'گواهی ذخیره شده است. برای تغییر، گواهی جدید را جای‌گذاری کنید.' : 'فایل certificate.crt یا cert.cer — برای ساخت توکن JWS و امضای هر صورتحساب لازم است.'}
                >
                  <TextArea
                    value={form.certificate}
                    onChange={(e) => setForm({ ...form, certificate: e.target.value })}
                    dir="ltr"
                    placeholder="-----BEGIN CERTIFICATE-----"
                    className="min-h-[90px] font-mono text-[11px]"
                  />
                </Field>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 sm:col-span-2">
                <div>
                  <p className="text-[12px] font-medium text-slate-700">ارسال خودکار پس از صدور فاکتور</p>
                  <p className="text-[10px] text-slate-400">فاکتورهای فروش جدید بدون دخالت دستی به سامانه ارسال می‌شوند.</p>
                </div>
                <Toggle checked={form.autoSend} onChange={(v) => setForm({ ...form, autoSend: v })} label="ارسال خودکار" />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
              <div>
                {cfg?.scope === 'user' && (
                  <Button variant="ghost" size="sm" icon="trash" onClick={clearMyConfig} disabled={busy === 'clear'} className="text-rose-600 hover:bg-rose-50">
                    حذف کارپوشهٔ شخصی
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" icon="refresh" onClick={testConnection} disabled={busy === 'test' || cfgLoading}>
                  تست اتصال
                </Button>
                <Button size="sm" icon="check" onClick={saveSettings} disabled={busy === 'settings' || cfgLoading}>
                  ذخیرهٔ کارپوشهٔ من
                </Button>
              </div>
            </div>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader title="وضعیت اتصال" icon="info" />
              <div className="space-y-2.5 p-4 text-[12px]">
                <Row label="منبع کارپوشه" value={cfg?.scope === 'user' ? 'شخصی (شما)' : cfg?.scope === 'business' ? 'کسب‌وکار' : 'تنظیم نشده'} />
                <Row label="سرویس مالیاتی" value={cfg?.api?.enabled === false ? 'غیرفعال توسط ادمین کل' : cfg?.api?.defaultMode === 'production' ? 'عملیاتی' : 'آزمایشی'} />
                <Row label="حالت" value={form.mode === 'production' ? 'عملیاتی' : 'آزمایشی'} />
                <Row label="شناسهٔ حافظه" value={form.memoryId || '—'} ltr />
                <Row label="کد اقتصادی" value={form.economicCode || '—'} ltr />
                <Row label="کلید خصوصی" value={cfg?.hasPrivateKey ? 'ذخیره شده' : 'ثبت نشده'} />
                <Row label="گواهی امضا" value={cfg?.hasCertificate ? 'ذخیره شده' : 'ثبت نشده'} />
                <Row label="وضعیت" value={cfg?.ready ? 'آمادهٔ ارسال' : 'ناقص'} />
              </div>
            </Card>
            <Card className="bg-amber-50/60">
              <div className="flex gap-2.5 p-4">
                <Icon name="alert" size={17} className="mt-0.5 shrink-0 text-amber-600" />
                <div className="text-[11px] leading-6 text-amber-800">
                  <p className="mb-1 font-bold">پیش‌نیاز ارسال واقعی</p>
                  <p>
                    ثبت‌نام در درگاه ملی، دریافت گواهی امضای الکترونیکی (certificate) و کلید خصوصی، و شناسهٔ حافظهٔ مالیاتی
                    الزامی است. جریان اتصال مطابق مستند رسمی است: nonce → توکن JWS → کلید عمومی سازمان → امضا و رمزگذاری JWE → ارسال.
                    کلید خصوصی را فقط روی سرور خودتان نگه دارید.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {tab === 'guide' && <Guide />}

      <Modal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        title="انتخاب فاکتور برای ارسال"
        description="فاکتورهای فروش بدون صورتحساب تأییدشده نمایش داده می‌شوند."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setSendOpen(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="shield" onClick={sendBulk} disabled={!selected.length || busy === 'bulk'}>
              ارسال {selected.length ? toFaDigits(selected.length) : ''} صورتحساب
            </Button>
          </>
        }
      >
        {eligible.length === 0 ? (
          <p className="py-8 text-center text-[12px] text-slate-500">فاکتور واجد شرایطی باقی نمانده است.</p>
        ) : (
          <div className="space-y-1.5">
            <label className="mb-2 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={selected.length === eligible.length}
                onChange={(e) => setSelected(e.target.checked ? eligible.map((i) => i.id) : [])}
                className="h-4 w-4 accent-brand-600"
              />
              انتخاب همه ({toFaDigits(eligible.length)} فاکتور)
            </label>
            {eligible.map((inv) => {
              const totals = invoiceTotals(inv)
              const contact = data.contacts.find((c) => c.id === inv.contactId)
              return (
                <label key={inv.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={selected.includes(inv.id)}
                    onChange={(e) => setSelected(e.target.checked ? [...selected, inv.id] : selected.filter((id) => id !== inv.id))}
                    className="h-4 w-4 accent-brand-600"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12px] font-semibold text-slate-800">
                      {inv.number} — {contact?.name ?? 'بدون طرف حساب'}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {jalaliShort(inv.date)} — مالیات {money(totals.tax)}
                    </span>
                  </span>
                  <span className="text-[12px] font-semibold text-slate-700">{money(totals.total)}</span>
                </label>
              )
            })}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `صورتحساب ${detail.invoiceNumber}` : ''}
        description={detail ? `${TAX_KIND_LABEL[detail.kind]} — ${TAX_STATUS_LABEL[detail.status]}` : ''}
        size="xl"
        footer={
          <Button variant="outline" size="sm" onClick={() => setDetail(null)}>
            بستن
          </Button>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Row label="شمارهٔ مالیاتی ۲۲ رقمی" value={detail.taxId || '—'} ltr />
              <Row label="شناسهٔ مرجع" value={detail.referenceId || '—'} ltr />
              <Row label="شناسهٔ یکتا (uid)" value={detail.uid || '—'} ltr />
              <Row label="نوع صورتحساب" value={TAX_INVOICE_TYPE_LABEL[detail.invoiceType] ?? detail.invoiceType} />
              <Row label="مبلغ کل" value={money(detail.amount)} />
              <Row label="مالیات بر ارزش افزوده" value={money(detail.taxAmount)} />
            </div>

            {detail.error && (
              <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-[11px] leading-6 text-rose-700 ring-1 ring-rose-100">
                <p className="font-bold">پیام سامانه</p>
                <p>{detail.error}</p>
              </div>
            )}

            <div>
              <p className="mb-2 text-[12px] font-semibold text-slate-700">بدنهٔ ارسال‌شده (JSON)</p>
              <pre dir="ltr" className="max-h-72 overflow-auto rounded-xl bg-slate-900 p-3 text-left text-[10px] leading-5 text-slate-200">
                {payloadPreview || 'بدنه‌ای ذخیره نشده است.'}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}

function Row({ label, value, ltr }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2">
      <span className="text-[11px] text-slate-400">{label}</span>
      <span dir={ltr ? 'ltr' : undefined} className="truncate text-[11px] font-semibold text-slate-700">
        {value}
      </span>
    </div>
  )
}

function Guide() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="سامانهٔ مودیان چگونه کار می‌کند؟" subtitle="خلاصهٔ جریان رسمی ثبت صورتحساب الکترونیکی" icon="info" />
        <div className="space-y-4 p-4 text-[12px] leading-7 text-slate-600">
          <p>
            سامانهٔ مودیان، پورتال سازمان امور مالیاتی برای تبادل اطلاعات مالی بین مودیان و سازمان است. فروشنده صورتحساب
            الکترونیکی را ثبت و به کارپوشهٔ خریدار ارسال می‌کند. خریدار ۳۰ روز فرصت دارد آن را تأیید یا رد کند؛ بدون واکنش،
            سامانه به‌صورت خودکار آن را تأیید می‌کند. اعتبار مالیاتی خرید فقط پس از تأیید صورتحساب قابل استفاده است.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { step: '۱', title: 'ثبت‌نام و دریافت مجوز', text: 'در my.tax.gov.ir پروندهٔ مالیاتی بسازید و کارپوشه و گواهی امضای الکترونیکی بگیرید.' },
              { step: '۲', title: 'تعریف کالا و شناسه', text: 'شناسهٔ کالا/خدمت و کد اقتصادی طرف حساب‌ها را ثبت کنید.' },
              { step: '۳', title: 'ارسال و پیگیری', text: 'صورتحساب را امضا و ارسال کنید؛ شمارهٔ مالیاتی و وضعیت را در کارپوشه ببینید.' },
            ].map((s) => (
              <div key={s.step} className="rounded-xl border border-slate-200 p-3.5">
                <span className="mb-2 grid h-7 w-7 place-items-center rounded-lg bg-brand-50 text-[12px] font-bold text-brand-700">{s.step}</span>
                <p className="mb-1 text-[12px] font-bold text-slate-800">{s.title}</p>
                <p className="text-[11px] leading-6 text-slate-500">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="ساختار شمارهٔ مالیاتی ۲۲ کاراکتری" icon="shield" />
          <div className="p-4">
            <div className="mb-3 flex overflow-hidden rounded-xl border border-slate-200 text-center" dir="ltr">
              {[
                { len: 6, label: 'حافظه', tone: 'bg-brand-50 text-brand-700' },
                { len: 5, label: 'تاریخ', tone: 'bg-emerald-50 text-emerald-700' },
                { len: 10, label: 'سریال', tone: 'bg-amber-50 text-amber-700' },
                { len: 1, label: 'کنترل', tone: 'bg-rose-50 text-rose-700' },
              ].map((p) => (
                <div key={p.label} className={cn('flex-1 px-1 py-2.5', p.tone)}>
                  <p className="text-[13px] font-bold">{p.len}</p>
                  <p className="text-[9px]">{p.label}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-6 text-slate-500">
              ۶ کاراکتر شناسهٔ حافظه + ۵ کاراکتر هگز روزهای گذشته از مبدأ + ۱۰ کاراکتر هگز سریال + ۱ رقم کنترلی Verhoeff.
              فاصلهٔ تاریخ صدور تا ارسال نباید بیشتر از یک هفته باشد.
            </p>
          </div>
        </Card>

        <Card>
          <CardHeader title="انواع صورتحساب الکترونیکی" icon="invoice" />
          <div className="space-y-2 p-4">
            {[
              { t: 'نوع اول', d: 'فاکتور رسمی با اطلاعات کامل فروشنده، خریدار و کالا.' },
              { t: 'نوع دوم', d: 'بدون اطلاعات الزامی خریدار؛ اطلاعات هویتی خریدار اختیاری است.' },
              { t: 'نوع سوم', d: 'رسید کارتخوان یا درگاه پرداخت؛ فقط مبلغ و اطلاعات پایانه.' },
            ].map((i) => (
              <div key={i.t} className="rounded-xl border border-slate-100 px-3 py-2.5">
                <p className="text-[12px] font-bold text-slate-800">{i.t}</p>
                <p className="text-[11px] leading-6 text-slate-500">{i.d}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="اصلاح، ابطال و برگشت از فروش" icon="edit" />
          <ul className="space-y-2 p-4 text-[11px] leading-6 text-slate-600">
            <li>• صورتحساب اصلاحی به صورتحساب مرجع نیاز دارد و آن را به‌طور خودکار باطل می‌کند.</li>
            <li>• اگر همهٔ کالاها برگشت داده شوند، باید صورتحساب ابطالی صادر شود، نه برگشت از فروش.</li>
            <li>• برگشت از فروش برای فاکتورهای صادراتی مجاز نیست؛ فقط اصلاح یا ابطال.</li>
            <li>• صورتحسابی که در سامانه ثبت نشده باشد، قابل اصلاح یا ابطال نیست.</li>
          </ul>
        </Card>

        <Card>
          <CardHeader title="مالیات بر ارزش افزوده" icon="chart" />
          <div className="p-4">
            <div dir="ltr" className="mb-3 rounded-xl bg-slate-900 px-3 py-2.5 text-center font-mono text-[11px] text-slate-100">
              VAT = tax(sales) − tax(purchases)
            </div>
            <p className="text-[11px] leading-6 text-slate-500">
              مالیات فروش منهای مالیات خرید تأییدشده، مالیات قابل پرداخت دورهٔ سه‌ماهه است. برای استفاده از اعتبار مالیاتی،
              فاکتور خرید باید توسط فروشنده در سامانه ثبت و توسط شما تأیید شده باشد.
            </p>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="لینک‌های رسمی و نکات اجرایی" icon="info" />
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {[
            { label: 'درگاه ملی خدمات مالیاتی', url: 'https://my.tax.gov.ir', desc: 'ثبت‌نام، کارپوشه و دریافت اطلاعات کاربری' },
            { label: 'سامانهٔ مودیان', url: 'https://tp.tax.gov.ir', desc: 'ارسال و پیگیری صورتحساب الکترونیکی' },
            { label: 'سازمان امور مالیاتی', url: 'https://tax.gov.ir', desc: 'قوانین، بخشنامه‌ها و استعلام شمارهٔ اقتصادی' },
          ].map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-3 transition hover:border-brand-300 hover:bg-brand-50/40"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
                <Icon name="shield" size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-semibold text-slate-800">{l.label}</span>
                <span className="block text-[10px] text-slate-400">{l.desc}</span>
              </span>
              <Icon name="chevron-start" size={14} className="text-slate-300" />
            </a>
          ))}
        </div>
        <div className="border-t border-slate-100 px-4 py-3 text-[10px] leading-6 text-slate-400">
          هر دو محیط «عملیاتی» و «آزمایشی» واقعی هستند و به سرور سازمان وصل می‌شوند؛ آزمایشی به sandboxrc.tax.gov.ir می‌رود.
          برای هر درخواست یک nonce تازه و توکن یک‌بارمصرف ساخته می‌شود. گواهی امضا باید با کلید خصوصی جفت باشد، وگرنه تست اتصال
          خطا می‌دهد. مستند مرجع: «دستورالعمل فنی اتصال به سامانه مودیان» نسخهٔ ۲ (RC_TICS.IS_v1.4).
        </div>
      </Card>
    </div>
  )
}
