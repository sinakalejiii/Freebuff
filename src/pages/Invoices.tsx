import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Modal, PageHeader, SearchInput, Select, TableWrap, Tabs, Td, Th, cn } from '../components/ui'
import { Icon } from '../components/icons'
import { invoiceTotals, jalaliShort, money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import { INVOICE_TYPE_LABEL, STATUS_LABEL, type InvoiceStatus, type InvoiceType } from '../lib/types'

const statusTone: Record<InvoiceStatus, 'green' | 'amber' | 'rose' | 'slate' | 'brand'> = {
  paid: 'green',
  partial: 'amber',
  unpaid: 'rose',
  draft: 'slate',
  canceled: 'slate',
}

type Filter = 'all' | InvoiceType

export default function Invoices() {
  const { data, saveInvoice, deleteInvoice } = useStore()
  const { businessId } = useBusiness()
  const navigate = useNavigate()
  const [tab, setTab] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | InvoiceStatus>('all')
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState('')

  const invoices = useMemo(() => {
    return data.invoices
      .filter((i) => i.businessId === businessId)
      .filter((i) => (tab === 'all' ? true : i.type === tab))
      .filter((i) => (status === 'all' ? true : i.status === status))
      .filter((i) => {
        if (!query.trim()) return true
        const contact = data.contacts.find((c) => c.id === i.contactId)
        const q = query.trim()
        return i.number.includes(q) || (contact?.name.includes(q) ?? false)
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [data, businessId, tab, status, query])

  const totals = useMemo(() => {
    const base = data.invoices.filter((i) => i.businessId === businessId && i.status !== 'canceled')
    const sum = (list: typeof base) => list.reduce((s, i) => s + invoiceTotals(i).total, 0)
    return {
      all: sum(base),
      paid: sum(base.filter((i) => i.status === 'paid')),
      open: sum(base.filter((i) => i.status === 'unpaid' || i.status === 'partial')),
      count: base.length,
    }
  }, [data, businessId])

  async function remove(id: string) {
    const res = await deleteInvoice(id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  async function markPaid(id: string) {
    const res = await saveInvoice({ status: 'paid' }, id)
    if (!res.ok) setError(res.error ?? 'تغییر وضعیت ناموفق بود.')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="فاکتور و اسناد فروش"
        subtitle="پیش‌فاکتور، فاکتور فروش و خرید را ثبت، پیگیری، چاپ و خروجی بگیرید."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('invoices', businessId)}>
              اکسل فاکتورها
            </Button>
            <Button size="sm" icon="plus" onClick={() => navigate('/invoices/new')}>
              فاکتور جدید
            </Button>
          </>
        }
      />

      {error && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'مجموع اسناد', value: money(totals.all), tone: 'text-slate-900' },
          { label: 'تسویه‌شده', value: money(totals.paid), tone: 'text-emerald-600' },
          { label: 'باز و وصول‌نشده', value: money(totals.open), tone: 'text-rose-600' },
          { label: 'تعداد فاکتور', value: `${num(totals.count)} سند`, tone: 'text-brand-600' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={cn('mt-1 text-[13px] font-extrabold sm:text-[15px]', s.tone)}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-100 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'all', label: 'همه' },
              { id: 'sale', label: 'فاکتور فروش' },
              { id: 'proforma', label: 'پیش‌فاکتور' },
              { id: 'purchase', label: 'خرید' },
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <SearchInput value={query} onChange={setQuery} placeholder="جستجوی شماره یا طرف حساب…" className="sm:w-56" />
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="sm:w-40">
              <option value="all">همه وضعیت‌ها</option>
              {(Object.keys(STATUS_LABEL) as InvoiceStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {invoices.length === 0 ? (
          <EmptyState
            icon="invoice"
            title="فاکتوری یافت نشد"
            description="با تغییر فیلترها جستجو کنید یا نخستین فاکتور خود را صادر کنید."
            action={
              <Button size="sm" icon="plus" onClick={() => navigate('/invoices/new')}>
                صدور فاکتور
              </Button>
            }
          />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>شماره</Th>
                <Th>نوع</Th>
                <Th>طرف حساب</Th>
                <Th>تاریخ صدور</Th>
                <Th>سررسید</Th>
                <Th>مبلغ کل</Th>
                <Th>وضعیت</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const contact = data.contacts.find((c) => c.id === inv.contactId)
                return (
                  <tr key={inv.id} className="transition hover:bg-slate-50/60">
                    <Td className="font-mono text-[12px] font-semibold text-slate-800">{inv.number}</Td>
                    <Td>
                      <span className="text-[11px] text-slate-500">{INVOICE_TYPE_LABEL[inv.type]}</span>
                    </Td>
                    <Td>
                      <p className="text-[12px] font-medium text-slate-700">{contact?.name ?? '—'}</p>
                      <p className="text-[10px] text-slate-400">{contact?.phone}</p>
                    </Td>
                    <Td className="text-[11px] whitespace-nowrap text-slate-500">{jalaliShort(inv.date)}</Td>
                    <Td className="text-[11px] whitespace-nowrap text-slate-500">{jalaliShort(inv.dueDate)}</Td>
                    <Td className="text-[12px] font-bold whitespace-nowrap text-slate-800">{money(invoiceTotals(inv).total)}</Td>
                    <Td>
                      <Badge tone={statusTone[inv.status]} dot>
                        {STATUS_LABEL[inv.status]}
                      </Badge>
                    </Td>
                    <Td>
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => navigate(`/invoices/${inv.id}/print`)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                          title="مشاهده، چاپ و خروجی"
                          aria-label="مشاهده، چاپ و خروجی"
                        >
                          <Icon name="eye" size={16} />
                        </button>
                        <button
                          onClick={() => navigate(`/invoices/${inv.id}/edit`)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-brand-50 hover:text-brand-600"
                          title="ویرایش"
                          aria-label="ویرایش"
                        >
                          <Icon name="edit" size={16} />
                        </button>
                        {inv.status !== 'paid' && inv.type === 'sale' && (
                          <button
                            onClick={() => markPaid(inv.id)}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600"
                            title="تسویه شد"
                            aria-label="تسویه شد"
                          >
                            <Icon name="check" size={16} />
                          </button>
                        )}
                        <button
                          onClick={() => setDeleting(inv.id)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          title="حذف"
                          aria-label="حذف"
                        >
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
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف فاکتور"
        description="این عمل قابل بازگشت نیست. آیا از حذف فاکتور مطمئن هستید؟"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              انصراف
            </Button>
            <Button variant="danger" size="sm" onClick={() => deleting && remove(deleting)}>
              حذف فاکتور
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-slate-600">
          فاکتور شماره <span className="font-mono font-bold">{data.invoices.find((i) => i.id === deleting)?.number}</span> حذف می‌شود و موجودی کالاهای آن بازگردانده خواهد شد.
        </p>
      </Modal>
    </div>
  )
}
