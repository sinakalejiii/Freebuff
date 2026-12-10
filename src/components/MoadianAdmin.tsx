import { useCallback, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'
import { Badge, Button, Card, CardHeader, Field, Modal, Select, TableWrap, Td, TextArea, TextInput, Th, Toggle, cn } from './ui'
import { Icon } from './icons'
import { toFaDigits } from '../lib/format'
import { ROLE_LABEL, type MoadianApiSettings, type MoadianSettings, type Role } from '../lib/types'

interface AdminBusiness {
  id: string
  name: string
  config: MoadianSettings | null
}

interface AdminUser {
  id: string
  name: string
  role: Role
  businessId: string | null
  businessName: string
  config: MoadianSettings | null
}

interface AdminData {
  api: MoadianApiSettings
  defaults: { sandbox: string; production: string }
  businesses: AdminBusiness[]
  users: AdminUser[]
  stats: { businessCartables: number; userCartables: number; sent: number; accepted: number }
}

const emptyForm = {
  memoryId: '',
  economicCode: '',
  clientId: '',
  privateKey: '',
  certificate: '',
  mode: 'production' as 'sandbox' | 'production',
  endpoint: '',
  autoSend: false,
  active: true,
}

export default function MoadianAdmin() {
  const [data, setData] = useState<AdminData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')

  const [apiForm, setApiForm] = useState<MoadianApiSettings | null>(null)
  const [bizId, setBizId] = useState('')
  const [bizForm, setBizForm] = useState({ ...emptyForm })
  const [userModal, setUserModal] = useState<AdminUser | null>(null)
  const [userForm, setUserForm] = useState({ ...emptyForm })

  const load = useCallback(async () => {
    setLoading(true)
    const res = await api.get<AdminData>('/api/moadian/admin')
    if (res.ok && res.data) {
      const payload = res.data
      setData(payload)
      setApiForm(payload.api)
      setBizId((prev) => prev || payload.businesses[0]?.id || '')
    } else {
      setError(res.error ?? 'دریافت تنظیمات مودیان ناموفق بود.')
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const selectedBiz = useMemo(() => data?.businesses.find((b) => b.id === bizId) ?? null, [data, bizId])

  useEffect(() => {
    if (!selectedBiz) return
    const c = selectedBiz.config
    setBizForm({
      memoryId: c?.memoryId ?? '',
      economicCode: c?.economicCode ?? '',
      clientId: c?.clientId ?? '',
      privateKey: '',
      certificate: '',
      mode: c?.mode ?? 'production',
      endpoint: c?.endpoint ?? '',
      autoSend: c?.autoSend ?? false,
      active: true,
    })
  }, [selectedBiz])

  async function saveApi() {
    if (!apiForm) return
    setBusy('api')
    setError('')
    setNotice('')
    const res = await api.put<MoadianApiSettings>('/api/moadian/admin/api', apiForm)
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'ذخیرهٔ تنظیمات اتصال ناموفق بود.')
      return
    }
    setNotice('تنظیمات اتصال سامانهٔ مودیان ذخیره شد.')
    await load()
  }

  async function saveBusiness() {
    if (!bizId) return
    setBusy('business')
    setError('')
    setNotice('')
    const res = await api.put<MoadianSettings>(`/api/moadian/admin/business/${bizId}`, bizForm)
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'ذخیرهٔ کارپوشهٔ کسب‌وکار ناموفق بود.')
      return
    }
    setNotice(`کارپوشهٔ کسب‌وکار ${selectedBiz?.name ?? ''} ذخیره شد.`)
    await load()
  }

  async function testScope(scope: 'business' | 'user', id: string) {
    setBusy(`test-${id}`)
    setError('')
    setNotice('')
    const res = await api.post<{ ok: boolean; message: string }>('/api/moadian/admin/test', { scope, id })
    setBusy('')
    if (res.ok) setNotice(res.data?.message ?? 'اتصال برقرار است.')
    else setError(res.data?.message ?? res.error ?? 'اتصال ناموفق بود.')
  }

  function openUser(u: AdminUser) {
    const c = u.config
    setUserForm({
      memoryId: c?.memoryId ?? '',
      economicCode: c?.economicCode ?? '',
      clientId: c?.clientId ?? '',
      privateKey: '',
      certificate: '',
      mode: c?.mode ?? 'production',
      endpoint: c?.endpoint ?? '',
      autoSend: c?.autoSend ?? false,
      active: true,
    })
    setUserModal(u)
  }

  async function saveUser() {
    if (!userModal) return
    setBusy('user')
    setError('')
    setNotice('')
    const res = await api.put<MoadianSettings>(`/api/moadian/admin/user/${userModal.id}`, { ...userForm, businessId: userModal.businessId })
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'ذخیرهٔ کارپوشهٔ کاربر ناموفق بود.')
      return
    }
    setNotice(`کارپوشهٔ ${userModal.name} ذخیره شد.`)
    setUserModal(null)
    await load()
  }

  async function clearUser() {
    if (!userModal) return
    setBusy('user')
    const res = await api.put(`/api/moadian/admin/user/${userModal.id}`, { clear: true })
    setBusy('')
    if (!res.ok) {
      setError(res.error ?? 'حذف کارپوشهٔ کاربر ناموفق بود.')
      return
    }
    setNotice(`کارپوشهٔ شخصی ${userModal.name} حذف شد.`)
    setUserModal(null)
    await load()
  }

  if (loading && !data) {
    return (
      <Card className="grid place-items-center py-16 text-[12px] text-slate-400">
        <span className="mb-3 h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
        در حال دریافت تنظیمات مودیان…
      </Card>
    )
  }

  return (
    <div className="animate-fade-up space-y-4">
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
          { label: 'کارپوشهٔ کسب‌وکارها', value: `${toFaDigits(data?.stats.businessCartables ?? 0)} مورد`, tone: 'text-brand-600' },
          { label: 'کارپوشهٔ شخصی کاربران', value: `${toFaDigits(data?.stats.userCartables ?? 0)} مورد`, tone: 'text-sky-600' },
          { label: 'صورتحساب ارسال‌شده', value: `${toFaDigits(data?.stats.sent ?? 0)} سند`, tone: 'text-slate-800' },
          { label: 'تأییدشده', value: `${toFaDigits(data?.stats.accepted ?? 0)} سند`, tone: 'text-emerald-600' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={cn('mt-1 text-[13px] font-extrabold sm:text-[15px]', s.tone)}>{s.value}</p>
          </Card>
        ))}
      </div>

      {/* ---------------------------- API connection ---------------------------- */}
      <Card>
        <CardHeader
          title="تنظیمات اولیهٔ اتصال به سامانهٔ مالیاتی"
          subtitle="این مقادیر سراسری است و برای همهٔ کارپوشه‌ها استفاده می‌شود."
          icon="shield"
          action={
            <div className="flex gap-2">
              <Button variant="outline" size="sm" icon="refresh" onClick={load} disabled={loading}>
                به‌روزرسانی
              </Button>
              <Button size="sm" icon="check" onClick={saveApi} disabled={busy === 'api'}>
                ذخیرهٔ اتصال
              </Button>
            </div>
          }
        />
        {apiForm && (
          <div className="grid gap-3.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="وضعیت سرویس" hint="با غیرفعال کردن، ارسال برای همهٔ کارپوشه‌ها متوقف می‌شود.">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5">
                <span className="text-[12px] text-slate-600">{apiForm.enabled ? 'فعال' : 'غیرفعال'}</span>
                <Toggle checked={apiForm.enabled} onChange={(v) => setApiForm({ ...apiForm, enabled: v })} label="فعال بودن سرویس" />
              </div>
            </Field>
            <Field label="محیط پیش‌فرض">
              <Select value={apiForm.defaultMode} onChange={(e) => setApiForm({ ...apiForm, defaultMode: e.target.value as 'sandbox' | 'production' })}>
                <option value="production">عملیاتی (Production)</option>
                <option value="sandbox">آزمایشی (Sandbox)</option>
              </Select>
            </Field>
            <Field label="مهلت پاسخ سرویس (میلی‌ثانیه)">
              <TextInput
                type="number"
                dir="ltr"
                value={apiForm.timeoutMs}
                onChange={(e) => setApiForm({ ...apiForm, timeoutMs: Number(e.target.value) })}
              />
            </Field>
            <Field label="آدرس سرویس آزمایشی">
              <TextInput dir="ltr" value={apiForm.sandboxUrl} onChange={(e) => setApiForm({ ...apiForm, sandboxUrl: e.target.value })} placeholder="https://sandboxrc.tax.gov.ir" />
            </Field>
            <Field label="آدرس سرویس عملیاتی">
              <TextInput dir="ltr" value={apiForm.productionUrl} onChange={(e) => setApiForm({ ...apiForm, productionUrl: e.target.value })} placeholder="https://tp.tax.gov.ir" />
            </Field>
            <Field label="مسیر پایهٔ API" hint="مطابق مستند رسمی نسخهٔ ۲">
              <TextInput dir="ltr" value={apiForm.apiPrefix} onChange={(e) => setApiForm({ ...apiForm, apiPrefix: e.target.value })} placeholder="/requestsmanager/api/v2" />
            </Field>
          </div>
        )}
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 text-[10px] leading-6 text-slate-400">
جریان رسمی اتصال: دریافت nonce → ساخت توکن JWS با گواهی و کلید خصوصی → دریافت کلید عمومی سازمان → امضای صورتحساب و رمزگذاری JWE → ارسال به /invoice. آدرس‌های پیش‌فرض رسمی هستند.
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* --------------------------- Business cartable --------------------------- */}
        <Card>
          <CardHeader title="کارپوشهٔ کسب‌وکار" subtitle="پیش‌فرض همهٔ کاربران همین کسب‌وکار." icon="store" />
          <div className="space-y-3.5 p-4">
            <Field label="انتخاب کسب‌وکار">
              <Select value={bizId} onChange={(e) => setBizId(e.target.value)}>
                {(data?.businesses ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={selectedBiz?.config?.ready ? 'green' : 'slate'} dot>
                {selectedBiz?.config?.ready ? 'آمادهٔ ارسال' : 'تنظیم نشده'}
              </Badge>
              {selectedBiz?.config?.mode === 'production' ? <Badge tone="green">عملیاتی</Badge> : <Badge tone="amber">آزمایشی</Badge>}
              <span className="text-[10px] text-slate-400">
                {selectedBiz?.config?.memoryId ? `حافظه: ${selectedBiz.config.memoryId}` : 'شناسهٔ حافظه ثبت نشده'}
              </span>
            </div>

            <CartableFields form={bizForm} setForm={setBizForm} />

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="outline" size="sm" icon="refresh" onClick={() => testScope('business', bizId)} disabled={!bizId || busy === `test-${bizId}`}>
                تست اتصال
              </Button>
              <Button size="sm" icon="check" onClick={saveBusiness} disabled={!bizId || busy === 'business'}>
                ذخیرهٔ کارپوشهٔ کسب‌وکار
              </Button>
            </div>
          </div>
        </Card>

        {/* ----------------------------- User cartables ----------------------------- */}
        <Card>
          <CardHeader title="کارپوشهٔ شخصی کاربران" subtitle="هر کاربر می‌تواند کارپوشهٔ خودش را داشته باشد." icon="users" />
          <TableWrap className="max-h-[430px] overflow-y-auto">
            <thead>
              <tr>
                <Th>کاربر</Th>
                <Th>کسب‌وکار</Th>
                <Th>کارپوشه</Th>
                <Th>عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {(data?.users ?? []).map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60">
                  <Td>
                    <span className="block text-[12px] font-semibold text-slate-800">{u.name}</span>
                    <span className="block text-[10px] text-slate-400">{ROLE_LABEL[u.role]}</span>
                  </Td>
                  <Td className="text-[11px] text-slate-500">{u.businessName}</Td>
                  <Td>
                    {u.config?.memoryId ? (
                      <Badge tone={u.config.ready ? 'green' : 'amber'} dot>
                        {u.config.ready ? 'آماده' : 'ناقص'}
                      </Badge>
                    ) : (
                      <Badge tone="slate">ندارد</Badge>
                    )}
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1">
                      <button onClick={() => openUser(u)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" title="تنظیم کارپوشه">
                        <Icon name="edit" size={15} />
                      </button>
                      {u.config?.memoryId && (
                        <button
                          onClick={() => testScope('user', u.id)}
                          disabled={busy === `test-${u.id}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
                          title="تست اتصال"
                        >
                          <Icon name="refresh" size={15} />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="border-t border-slate-100 px-4 py-3 text-[10px] leading-6 text-slate-400">
            کاربر در صفحهٔ «سامانه مودیان» می‌تواند کارپوشهٔ شخصی خود را وارد کند. تا وقتی کارپوشهٔ شخصی نداشته باشد، کارپوشهٔ کسب‌وکار استفاده می‌شود.
          </div>
        </Card>
      </div>

      <Modal
        open={Boolean(userModal)}
        onClose={() => setUserModal(null)}
        title={userModal ? `کارپوشهٔ ${userModal.name}` : ''}
        description={userModal ? `${userModal.businessName} — ${ROLE_LABEL[userModal.role]}` : ''}
        size="lg"
        footer={
          <>
            {userModal?.config?.memoryId && (
              <Button variant="ghost" size="sm" icon="trash" onClick={clearUser} disabled={busy === 'user'} className="text-rose-600 hover:bg-rose-50">
                حذف کارپوشه
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setUserModal(null)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={saveUser} disabled={busy === 'user'}>
              ذخیره
            </Button>
          </>
        }
      >
        <CartableFields form={userForm} setForm={setUserForm} />
      </Modal>
    </div>
  )
}

function CartableFields({
  form,
  setForm,
}: {
  form: typeof emptyForm
  setForm: (v: typeof emptyForm) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="شناسهٔ حافظهٔ مالیاتی (clientId)" hint="۶ کاراکتر حرف و رقم — مثل A11216" required>
        <TextInput
          dir="ltr"
          maxLength={6}
          value={form.memoryId}
          onChange={(e) => setForm({ ...form, memoryId: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 6) })}
          placeholder="A11216"
        />
      </Field>
      <Field label="شناسهٔ مالیاتی مودی (tins)" hint="۱۱ یا ۱۴ رقم" required>
        <TextInput
          dir="ltr"
          maxLength={14}
          value={form.economicCode}
          onChange={(e) => setForm({ ...form, economicCode: e.target.value.replace(/\D/g, '').slice(0, 14) })}
          placeholder="14003778990"
        />
      </Field>
      <Field label="شناسهٔ یکتا (اختیاری)">
        <TextInput dir="ltr" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value.toUpperCase() })} placeholder="A11216" />
      </Field>
      <Field label="حالت">
        <Select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value as 'sandbox' | 'production' })}>
          <option value="production">عملیاتی</option>
          <option value="sandbox">آزمایشی</option>
        </Select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="آدرس سرویس (اختیاری)" hint="خالی بگذارید تا آدرس سراسری استفاده شود.">
          <TextInput dir="ltr" value={form.endpoint} onChange={(e) => setForm({ ...form, endpoint: e.target.value })} placeholder="https://tp.tax.gov.ir" />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="کلید خصوصی امضا" hint="فایل private.pem — خالی بگذارید تا کلید قبلی بماند.">
          <TextArea
            dir="ltr"
            value={form.privateKey}
            onChange={(e) => setForm({ ...form, privateKey: e.target.value })}
            placeholder="-----BEGIN PRIVATE KEY-----"
            className="min-h-[90px] font-mono text-[11px]"
          />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="گواهی امضا (Certificate)" hint="فایل certificate.crt — خالی بگذارید تا گواهی قبلی بماند.">
          <TextArea
            dir="ltr"
            value={form.certificate}
            onChange={(e) => setForm({ ...form, certificate: e.target.value })}
            placeholder="-----BEGIN CERTIFICATE-----"
            className="min-h-[90px] font-mono text-[11px]"
          />
        </Field>
      </div>
      <div className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 sm:col-span-2">
        <span className="text-[12px] text-slate-700">ارسال خودکار فاکتورهای فروش این کارپوشه</span>
        <Toggle checked={form.autoSend} onChange={(v) => setForm({ ...form, autoSend: v })} label="ارسال خودکار" />
      </div>
    </div>
  )
}
