import { useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Select, TableWrap, Tabs, Td, Th } from '../components/ui'
import { Icon } from '../components/icons'
import { daysFromNow, jalaliShort, money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import { CHECK_STATUS_LABEL, type Check } from '../lib/types'

const blank = {
  type: 'received' as Check['type'],
  contactId: '',
  accountId: '',
  bank: '',
  number: '',
  amount: 0,
  dueDate: daysFromNow(30),
  status: 'pending' as Check['status'],
  note: '',
}

export default function Checks() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const checks = data.checks.filter((c) => c.businessId === businessId)
  const contacts = data.contacts.filter((c) => c.businessId === businessId)
  const accounts = data.accounts.filter((a) => a.businessId === businessId)

  const [tab, setTab] = useState<'all' | 'received' | 'paid'>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Check | null>(null)
  const [form, setForm] = useState(blank)
  const [deleting, setDeleting] = useState<Check | null>(null)
  const [error, setError] = useState('')

  const contactName = (id: string | null) => contacts.find((c) => c.id === id)?.name ?? '—'

  const rows = useMemo(
    () =>
      checks
        .filter((c) => (tab === 'all' ? true : c.type === tab))
        .filter((c) => !query.trim() || contactName(c.contactId).includes(query) || c.number.includes(query) || c.bank.includes(query))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [checks, tab, query, contacts],
  )

  const received = checks.filter((c) => c.type === 'received' && c.status === 'pending').reduce((s, c) => s + c.amount, 0)
  const paid = checks.filter((c) => c.type === 'paid' && c.status === 'pending').reduce((s, c) => s + c.amount, 0)
  const bounced = checks.filter((c) => c.status === 'bounced').length

  function openNew() {
    setEditing(null)
    setForm({ ...blank, contactId: contacts[0]?.id ?? '', accountId: accounts[0]?.id ?? '' })
    setError('')
    setOpen(true)
  }

  function openEdit(c: Check) {
    setEditing(c)
    setForm({
      type: c.type,
      contactId: c.contactId ?? '',
      accountId: c.accountId ?? '',
      bank: c.bank,
      number: c.number,
      amount: c.amount,
      dueDate: c.dueDate,
      status: c.status,
      note: c.note,
    })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.number.trim() || form.amount <= 0) {
      setError('شماره چک و مبلغ معتبر الزامی است.')
      return
    }
    const res = await save(
      'checks',
      { ...form, contactId: form.contactId || null, accountId: form.accountId || null, businessId },
      editing?.id,
    )
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function setStatus(id: string, status: Check['status']) {
    const current = checks.find((c) => c.id === id)
    if (!current) return
    await save('checks', { ...current, status, businessId }, id)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await remove('checks', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="مدیریت چک"
        subtitle="چک‌های دریافتی و پرداختی، سررسیدها و وضعیت وصول."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('checks', businessId)}>
              اکسل چک‌ها
            </Button>
            <Button size="sm" icon="plus" onClick={openNew}>
              ثبت چک
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'چک دریافتی در جریان', value: money(received), tone: 'text-emerald-600' },
          { label: 'چک پرداختی در جریان', value: money(paid), tone: 'text-rose-600' },
          { label: 'چک برگشتی', value: `${num(bounced)} فقره`, tone: 'text-amber-600' },
          { label: 'کل چک‌ها', value: `${num(checks.length)} فقره`, tone: 'text-slate-900' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={`mt-1 text-[13px] font-extrabold sm:text-[14px] ${s.tone}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <Tabs value={tab} onChange={setTab} items={[{ id: 'all', label: 'همه چک‌ها' }, { id: 'received', label: 'دریافتی' }, { id: 'paid', label: 'پرداختی' }]} />
          <SearchInput value={query} onChange={setQuery} placeholder="جستجوی طرف حساب یا شماره چک…" className="sm:w-64" />
        </div>

        {rows.length === 0 ? (
          <EmptyState icon="cheque" title="چکی ثبت نشده" description="چک‌های دریافتی و پرداختی خود را ثبت کنید تا سررسیدها را از دست ندهید." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>نوع</Th>
                <Th>طرف حساب</Th>
                <Th>بانک / شماره</Th>
                <Th>مبلغ</Th>
                <Th>سررسید</Th>
                <Th>وضعیت</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const days = Math.ceil((new Date(c.dueDate).getTime() - Date.now()) / 86400000)
                return (
                  <tr key={c.id} className="transition hover:bg-slate-50/60">
                    <Td>
                      <Badge tone={c.type === 'received' ? 'green' : 'rose'} dot>
                        {c.type === 'received' ? 'دریافتی' : 'پرداختی'}
                      </Badge>
                    </Td>
                    <Td className="text-[12px] font-medium text-slate-800">{contactName(c.contactId)}</Td>
                    <Td>
                      <p className="text-[11px] text-slate-600">بانک {c.bank}</p>
                      <p className="font-mono text-[10px] text-slate-400">{c.number}</p>
                    </Td>
                    <Td className="text-[11px] font-bold whitespace-nowrap sm:text-[12px]">{money(c.amount)}</Td>
                    <Td className="text-[11px] whitespace-nowrap">
                      <p className="text-slate-600">{jalaliShort(c.dueDate)}</p>
                      <p className={days < 0 ? 'text-rose-500' : days <= 7 ? 'text-amber-600' : 'text-slate-400'}>
                        {days < 0 ? `${num(-days)} روز گذشته` : days === 0 ? 'امروز' : `${num(days)} روز مانده`}
                      </p>
                    </Td>
                    <Td>
                      <Select value={c.status} onChange={(e) => setStatus(c.id, e.target.value as Check['status'])} className="w-28 py-1.5 text-[11px]">
                        {(Object.keys(CHECK_STATUS_LABEL) as Check['status'][]).map((s) => (
                          <option key={s} value={s}>
                            {CHECK_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </Select>
                    </Td>
                    <Td>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => openEdit(c)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                          <Icon name="edit" size={16} />
                        </button>
                        <button onClick={() => setDeleting(c)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="حذف">
                          <Icon name="trash" size={16} />
                        </button>
                      </div>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'ویرایش چک' : 'ثبت چک جدید'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submit}>
              ذخیره
            </Button>
          </>
        }
      >
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="نوع چک">
              <div className="flex gap-2">
                {(['received', 'paid'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setForm({ ...form, type: t })}
                    className={`flex-1 rounded-xl border px-3 py-2 text-[12px] font-medium transition ${form.type === t ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500'}`}
                  >
                    {t === 'received' ? 'چک دریافتی' : 'چک پرداختی'}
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
          <Field label="حساب مرتبط">
            <Select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
              <option value="">— بدون حساب —</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="بانک">
            <input
              value={form.bank}
              onChange={(e) => setForm({ ...form, bank: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="شماره چک" required>
            <input
              dir="ltr"
              value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="مبلغ (تومان)" required>
            <input
              type="number"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="تاریخ سررسید">
            <input
              type="date"
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="وضعیت">
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Check['status'] })}>
              {(Object.keys(CHECK_STATUS_LABEL) as Check['status'][]).map((s) => (
                <option key={s} value={s}>
                  {CHECK_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="توضیحات">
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
        title="حذف چک"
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
        <p className="text-[13px] text-slate-600">
          چک {deleting?.number} به مبلغ {money(deleting?.amount ?? 0)} حذف می‌شود.
        </p>
      </Modal>
    </div>
  )
}
