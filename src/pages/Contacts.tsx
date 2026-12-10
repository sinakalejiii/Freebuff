import { useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Select, TableWrap, Tabs, Td, Th } from '../components/ui'
import { Icon } from '../components/icons'
import { invoiceTotals, jalaliShort, money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import { CONTACT_ROLE_LABEL, type Contact, type ContactRole } from '../lib/types'

const blank = {
  name: '',
  kind: 'person' as Contact['kind'],
  role: 'customer' as ContactRole,
  phone: '',
  email: '',
  address: '',
  taxId: '',
  note: '',
}

export default function Contacts() {
  const { data, save, remove } = useStore()
  const { businessId, isSuperAdmin } = useBusiness()
  const contacts = data.contacts.filter((c) => c.businessId === businessId)
  const invoices = data.invoices.filter((i) => i.businessId === businessId)
  const paymentList = data.payments.filter((p) => p.businessId === businessId)

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | ContactRole>('all')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [form, setForm] = useState(blank)
  const [deleting, setDeleting] = useState<Contact | null>(null)
  const [error, setError] = useState('')

  const rows = useMemo(() => {
    return contacts
      .filter((c) => (filter === 'all' ? true : c.role === filter || c.role === 'both'))
      .filter((c) => !query.trim() || c.name.includes(query) || c.phone.includes(query) || c.address.includes(query))
      .map((contact) => {
        const own = invoices.filter((i) => i.contactId === contact.id && i.type === 'sale')
        const total = own.filter((i) => i.status !== 'canceled').reduce((s, i) => s + invoiceTotals(i).total, 0)
        const open = own
          .filter((i) => i.status === 'unpaid' || i.status === 'partial')
          .reduce((s, i) => s + invoiceTotals(i).total, 0)
        const paid = paymentList
          .filter((p) => p.contactId === contact.id && p.type === 'receive')
          .reduce((s, p) => s + p.amount, 0)
        const last = own.sort((a, b) => b.date.localeCompare(a.date))[0]
        return { contact, total, open, paid, count: own.length, lastDate: last?.date }
      })
  }, [contacts, invoices, paymentList, query, filter])

  const receivables = rows.reduce((s, r) => s + r.open, 0)

  function openNew() {
    setEditing(null)
    setForm(blank)
    setError('')
    setOpen(true)
  }

  function openEdit(c: Contact) {
    setEditing(c)
    setForm({ name: c.name, kind: c.kind, role: c.role, phone: c.phone, email: c.email, address: c.address, taxId: c.taxId, note: c.note })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.name.trim()) {
      setError('نام طرف حساب الزامی است.')
      return
    }
    const res = await save('contacts', { ...form, businessId }, editing?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await remove('contacts', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="طرف حساب‌ها"
        subtitle="مشتریان و تأمین‌کنندگان، مانده حساب و سابقه معاملات."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('contacts', businessId)}>
              اکسل طرف حساب‌ها
            </Button>
            <Button size="sm" icon="user-plus" onClick={openNew}>
              طرف حساب جدید
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'کل طرف حساب‌ها', value: `${num(contacts.length)} مورد` },
          { label: 'مشتریان', value: `${num(contacts.filter((c) => c.role === 'customer' || c.role === 'both').length)} مورد` },
          { label: 'تأمین‌کنندگان', value: `${num(contacts.filter((c) => c.role === 'supplier' || c.role === 'both').length)} مورد` },
          { label: 'مانده مطالبات', value: money(receivables) },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className="mt-1 text-[13px] font-extrabold text-slate-900 sm:text-[14px]">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 lg:flex-row lg:items-center lg:justify-between lg:p-4">
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { id: 'all', label: 'همه' },
              { id: 'customer', label: 'مشتریان' },
              { id: 'supplier', label: 'تأمین‌کنندگان' },
            ]}
          />
          <SearchInput value={query} onChange={setQuery} placeholder="جستجوی نام، موبایل یا آدرس…" className="lg:w-72" />
        </div>

        {rows.length === 0 ? (
          <EmptyState
            icon="users"
            title="طرف حسابی یافت نشد"
            description="مشتری یا تأمین‌کننده جدیدی تعریف کنید."
            action={
              <Button size="sm" icon="user-plus" onClick={openNew}>
                افزودن
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>نام</Th>
                <Th>نوع</Th>
                <Th>نقش</Th>
                <Th>تماس</Th>
                <Th>فاکتور</Th>
                <Th>مانده بدهی</Th>
                <Th>آخرین خرید</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ contact: c, open: debt, count, lastDate }) => (
                <tr key={c.id} className="transition hover:bg-slate-50/60">
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={c.name} size="sm" />
                      <div>
                        <p className="text-[12px] font-semibold text-slate-800">{c.name}</p>
                        <p className="max-w-[160px] truncate text-[10px] text-slate-400">{c.address || '—'}</p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={c.kind === 'company' ? 'violet' : 'slate'}>{c.kind === 'company' ? 'حقوقی' : 'حقیقی'}</Badge>
                  </Td>
                  <Td>
                    <Badge tone={c.role === 'supplier' ? 'amber' : c.role === 'both' ? 'brand' : 'green'}>{CONTACT_ROLE_LABEL[c.role]}</Badge>
                  </Td>
                  <Td>
                    <p className="text-[11px]" dir="ltr">
                      {c.phone}
                    </p>
                    <p className="text-[10px] text-slate-400" dir="ltr">
                      {c.email}
                    </p>
                  </Td>
                  <Td className="text-[12px]">{num(count)}</Td>
                  <Td className={debt > 0 ? 'text-[11px] font-bold text-rose-600 sm:text-[12px]' : 'text-[11px] text-emerald-600 sm:text-[12px]'}>{money(debt)}</Td>
                  <Td className="text-[11px] whitespace-nowrap text-slate-500">{lastDate ? jalaliShort(lastDate) : '—'}</Td>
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
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'ویرایش طرف حساب' : 'طرف حساب جدید'}
        description="مشتری، تأمین‌کننده یا هر دو."
        size="lg"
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
            <Field label="نام / عنوان" required>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                placeholder="نام شخص یا شرکت"
              />
            </Field>
          </div>
          <Field label="نوع شخص">
            <div className="flex gap-2">
              {(['person', 'company'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, kind: t })}
                  className={`flex-1 rounded-xl border px-3 py-2 text-[12px] font-medium transition ${form.kind === t ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500'}`}
                >
                  {t === 'person' ? 'حقیقی' : 'حقوقی'}
                </button>
              ))}
            </div>
          </Field>
          <Field label="نقش">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as ContactRole })}>
              {(Object.keys(CONTACT_ROLE_LABEL) as ContactRole[]).map((r) => (
                <option key={r} value={r}>
                  {CONTACT_ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="موبایل / تلفن">
            <input
              dir="ltr"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
              placeholder="09123456789"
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
          <Field label="کد اقتصادی / ملی">
            <input
              dir="ltr"
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="آدرس">
              <textarea
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="min-h-[64px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="یادداشت">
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
        title="حذف طرف حساب"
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
        <p className="text-[13px] leading-6 text-slate-600">
          آیا از حذف «{deleting?.name}» مطمئن هستید؟ فاکتورهای صادرشده حذف نمی‌شوند.
          {isSuperAdmin && <span className="mt-2 block text-[11px] text-slate-400">این عملیات روی کسب‌وکار انتخاب‌شده اعمال می‌شود.</span>}
        </p>
      </Modal>
    </div>
  )
}
