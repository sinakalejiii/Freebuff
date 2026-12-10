import { useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Select, TableWrap, Tabs, Td, Th } from '../components/ui'
import { Icon } from '../components/icons'
import { jalaliShort, money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import { METHOD_LABEL, type Payment } from '../lib/types'

const blank = {
  type: 'receive' as Payment['type'],
  contactId: '',
  accountId: '',
  amount: 0,
  date: new Date().toISOString().slice(0, 10),
  method: 'transfer' as Payment['method'],
  note: '',
}

export default function Payments() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const payments = data.payments.filter((p) => p.businessId === businessId)
  const contacts = data.contacts.filter((c) => c.businessId === businessId)
  const accounts = data.accounts.filter((a) => a.businessId === businessId)

  const [tab, setTab] = useState<'all' | 'receive' | 'pay'>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(blank)
  const [deleting, setDeleting] = useState<Payment | null>(null)
  const [error, setError] = useState('')

  const contactName = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? '—'
  const accountName = (id: string | null) => accounts.find((a) => a.id === id)?.name ?? '—'

  const rows = useMemo(
    () =>
      payments
        .filter((p) => (tab === 'all' ? true : p.type === tab))
        .filter((p) => !query.trim() || contactName(p.contactId).includes(query) || p.note.includes(query))
        .sort((a, b) => b.date.localeCompare(a.date)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [payments, tab, query, contacts],
  )

  const cashIn = payments.filter((p) => p.type === 'receive').reduce((s, p) => s + p.amount, 0)
  const cashOut = payments.filter((p) => p.type === 'pay').reduce((s, p) => s + p.amount, 0)

  async function submit() {
    if (!form.amount || form.amount <= 0) {
      setError('مبلغ معتبر وارد کنید.')
      return
    }
    const res = await save('payments', { ...form, contactId: form.contactId || null, accountId: form.accountId || null, businessId })
    if (!res.ok) {
      setError(res.error ?? 'ثبت ناموفق بود.')
      return
    }
    setForm(blank)
    setOpen(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await remove('payments', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="دریافت و پرداخت"
        subtitle="جریان نقدی، تسویه فاکتورها و تراکنش‌های حساب‌ها."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('payments', businessId)}>
              اکسل تراکنش‌ها
            </Button>
            <Button size="sm" icon="plus" onClick={() => { setError(''); setOpen(true) }}>
              ثبت تراکنش
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'کل دریافت‌ها', value: money(cashIn), tone: 'text-emerald-600' },
          { label: 'کل پرداخت‌ها', value: money(cashOut), tone: 'text-rose-600' },
          { label: 'مانده نقدی', value: money(cashIn - cashOut), tone: 'text-slate-900' },
          { label: 'تعداد تراکنش', value: `${num(payments.length)} مورد`, tone: 'text-brand-600' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={`mt-1 text-[13px] font-extrabold sm:text-[14px] ${s.tone}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <Tabs value={tab} onChange={setTab} items={[{ id: 'all', label: 'همه' }, { id: 'receive', label: 'دریافتی' }, { id: 'pay', label: 'پرداختی' }]} />
          <SearchInput value={query} onChange={setQuery} placeholder="جستجوی طرف حساب…" className="sm:w-64" />
        </div>

        {rows.length === 0 ? (
          <EmptyState icon="wallet" title="تراکنشی ثبت نشده" description="اولین دریافت یا پرداخت خود را ثبت کنید." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>نوع</Th>
                <Th>طرف حساب</Th>
                <Th>حساب</Th>
                <Th>روش</Th>
                <Th>تاریخ</Th>
                <Th>مبلغ</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} className="transition hover:bg-slate-50/60">
                  <Td>
                    <Badge tone={p.type === 'receive' ? 'green' : 'rose'} dot>
                      {p.type === 'receive' ? 'دریافت' : 'پرداخت'}
                    </Badge>
                  </Td>
                  <Td className="text-[12px] font-medium text-slate-800">{contactName(p.contactId)}</Td>
                  <Td className="text-[11px] text-slate-500">{accountName(p.accountId)}</Td>
                  <Td className="text-[11px] text-slate-500">{METHOD_LABEL[p.method]}</Td>
                  <Td className="text-[11px] whitespace-nowrap text-slate-500">{jalaliShort(p.date)}</Td>
                  <Td className={`text-[11px] font-bold whitespace-nowrap sm:text-[12px] ${p.type === 'receive' ? 'text-emerald-600' : 'text-rose-600'}`}>{money(p.amount)}</Td>
                  <Td>
                    <div className="flex justify-center">
                      <button onClick={() => setDeleting(p)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="حذف">
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="ثبت تراکنش مالی"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submit}>
              ثبت
            </Button>
          </>
        }
      >
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="نوع تراکنش">
              <div className="flex gap-2">
                {(['receive', 'pay'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm({ ...form, type: t })}
                    className={`flex-1 rounded-xl border px-3 py-2 text-[12px] font-medium transition ${
                      form.type === t
                        ? t === 'receive'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    {t === 'receive' ? 'دریافت از مشتری' : 'پرداخت به تأمین‌کننده'}
                  </button>
                ))}
              </div>
            </Field>
          </div>
          <Field label="طرف حساب">
            <Select value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
              <option value="">— بدون طرف حساب —</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="حساب">
            <Select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
              <option value="">— بدون حساب —</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="مبلغ (تومان)" required>
            <input
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="تاریخ">
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="روش">
            <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Payment['method'] })}>
              {(Object.keys(METHOD_LABEL) as Payment['method'][]).map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="توضیح">
            <input
              value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف تراکنش"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              انصراف
            </Button>
            <Button variant="danger" size="sm" onClick={confirmDelete}>
              حذف
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">این تراکنش به مبلغ {money(deleting?.amount ?? 0)} حذف خواهد شد.</p>
      </Modal>
    </div>
  )
}
