import { useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Select, TableWrap, Td, Th, cn } from '../components/ui'
import { Icon } from '../components/icons'
import { money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import { ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '../lib/types'

const blank = {
  name: '',
  type: 'bank' as AccountType,
  bank: '',
  number: '',
  balance: 0,
  active: true,
  note: '',
}

const typeTone: Record<AccountType, 'brand' | 'green' | 'violet' | 'slate'> = {
  bank: 'brand',
  cash: 'green',
  pos: 'violet',
  other: 'slate',
}

export default function Accounts() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const accounts = data.accounts.filter((a) => a.businessId === businessId)
  const payments = data.payments.filter((p) => p.businessId === businessId)

  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Account | null>(null)
  const [form, setForm] = useState(blank)
  const [deleting, setDeleting] = useState<Account | null>(null)
  const [error, setError] = useState('')

  const rows = useMemo(
    () =>
      accounts
        .filter((a) => !query.trim() || a.name.includes(query) || a.bank.includes(query) || a.number.includes(query))
        .map((account) => {
          const received = payments.filter((p) => p.accountId === account.id && p.type === 'receive').reduce((s, p) => s + p.amount, 0)
          const paid = payments.filter((p) => p.accountId === account.id && p.type === 'pay').reduce((s, p) => s + p.amount, 0)
          return { account, received, paid, net: account.balance + received - paid }
        }),
    [accounts, payments, query],
  )

  const totalBalance = rows.reduce((s, r) => s + r.net, 0)

  function openNew() {
    setEditing(null)
    setForm(blank)
    setError('')
    setOpen(true)
  }

  function openEdit(a: Account) {
    setEditing(a)
    setForm({ name: a.name, type: a.type, bank: a.bank, number: a.number, balance: a.balance, active: Boolean(a.active), note: a.note })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.name.trim()) {
      setError('نام حساب الزامی است.')
      return
    }
    const res = await save('accounts', { ...form, businessId }, editing?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await remove('accounts', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="حساب‌های مالی"
        subtitle="حساب‌های بانکی، صندوق نقدی و دستگاه‌های کارتخوان را مدیریت کنید."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('accounts', businessId)}>
              اکسل حساب‌ها
            </Button>
            <Button size="sm" icon="plus" onClick={openNew}>
              حساب جدید
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'تعداد حساب', value: `${num(accounts.length)} حساب` },
          { label: 'موجودی کل', value: money(totalBalance), tone: 'text-emerald-600' },
          { label: 'حساب‌های بانکی', value: `${num(accounts.filter((a) => a.type === 'bank').length)} مورد` },
          { label: 'صندوق و کارتخوان', value: `${num(accounts.filter((a) => a.type !== 'bank').length)} مورد` },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={cn('mt-1 text-[13px] font-extrabold sm:text-[14px]', s.tone ?? 'text-slate-900')}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <SearchInput value={query} onChange={setQuery} placeholder="جستجوی نام حساب، بانک یا شماره…" className="sm:w-72" />
          <p className="text-[11px] text-slate-400">موجودی هر حساب = موجودی اولیه + دریافت‌ها − پرداخت‌ها</p>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon="card" title="حسابی تعریف نشده" description="برای ثبت دریافت و پرداخت، ابتدا حساب بانکی یا صندوق بسازید." action={<Button size="sm" icon="plus" onClick={openNew}>حساب جدید</Button>} />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>حساب</Th>
                <Th>نوع</Th>
                <Th>بانک / شماره</Th>
                <Th>موجودی اولیه</Th>
                <Th>دریافت</Th>
                <Th>پرداخت</Th>
                <Th>موجودی فعلی</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ account: a, received, paid, net }) => (
                <tr key={a.id} className="transition hover:bg-slate-50/60">
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-500">
                        <Icon name={a.type === 'cash' ? 'wallet' : a.type === 'pos' ? 'card' : 'home'} size={17} />
                      </span>
                      <div>
                        <p className="text-[12px] font-semibold text-slate-800">{a.name}</p>
                        <p className="text-[10px] text-slate-400">{a.note || (a.active ? 'فعال' : 'غیرفعال')}</p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={typeTone[a.type]}>{ACCOUNT_TYPE_LABEL[a.type]}</Badge>
                  </Td>
                  <Td>
                    <p className="text-[11px] text-slate-600">{a.bank || '—'}</p>
                    <p className="font-mono text-[10px] text-slate-400" dir="ltr">
                      {a.number}
                    </p>
                  </Td>
                  <Td className="text-[11px] whitespace-nowrap text-slate-500">{money(a.balance)}</Td>
                  <Td className="text-[11px] whitespace-nowrap text-emerald-600">{money(received)}</Td>
                  <Td className="text-[11px] whitespace-nowrap text-rose-600">{money(paid)}</Td>
                  <Td className="text-[12px] font-bold whitespace-nowrap text-slate-900">{money(net)}</Td>
                  <Td>
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => openEdit(a)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                        <Icon name="edit" size={16} />
                      </button>
                      <button onClick={() => setDeleting(a)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="حذف">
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
        title={editing ? 'ویرایش حساب' : 'حساب جدید'}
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
            <Field label="نام حساب" required>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                placeholder="مثلاً حساب جاری بانک ملت"
              />
            </Field>
          </div>
          <Field label="نوع حساب">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AccountType })}>
              {(Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => (
                <option key={t} value={t}>
                  {ACCOUNT_TYPE_LABEL[t]}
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
          <Field label="شماره حساب / کارت">
            <input
              dir="ltr"
              value={form.number}
              onChange={(e) => setForm({ ...form, number: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="موجودی اولیه (تومان)">
            <input
              type="number"
              value={form.balance}
              onChange={(e) => setForm({ ...form, balance: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="توضیحات">
              <input
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
              />
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف حساب"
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
        <p className="text-[13px] text-slate-600">حساب «{deleting?.name}» حذف می‌شود. تراکنش‌های ثبت‌شده بدون حساب باقی می‌مانند.</p>
      </Modal>
    </div>
  )
}
