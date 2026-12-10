import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBusiness, useStore } from '../lib/store'
import { Avatar, Badge, Button, Card, CardHeader, PageHeader, Progress, TableWrap, Td, Th, cn } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { AreaChart, BarChart, Donut } from '../components/charts'
import { invoiceTotals, jalali, jalaliMonth, jalaliShort, money, num, shortMoney } from '../lib/format'
import { exportAllExcel } from '../lib/api'
import { STATUS_LABEL, type InvoiceStatus } from '../lib/types'

const statusTone: Record<InvoiceStatus, 'green' | 'amber' | 'rose' | 'slate' | 'brand'> = {
  paid: 'green',
  partial: 'amber',
  unpaid: 'rose',
  draft: 'slate',
  canceled: 'slate',
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  tone,
  delta,
}: {
  label: string
  value: string
  hint: string
  icon: IconName
  tone: 'brand' | 'green' | 'amber' | 'rose'
  delta?: number
}) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600',
    green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
  }
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-[15px] leading-6 font-extrabold text-slate-900 sm:text-[19px]">{value}</p>
        </div>
        <span className={cn('grid h-10 w-10 place-items-center rounded-xl', tones[tone])}>
          <Icon name={icon} size={19} />
        </span>
      </div>
      <div className="mt-3 flex items-center gap-1.5">
        {typeof delta === 'number' && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold',
              delta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
            )}
          >
            <Icon name="trend" size={11} className={delta >= 0 ? '' : 'rotate-90'} />
            {num(Math.abs(Math.round(delta)))}٪
          </span>
        )}
        <span className="truncate text-[10px] text-slate-400">{hint}</span>
      </div>
    </Card>
  )
}

export default function Dashboard() {
  const { data, user, settings } = useStore()
  const { businessId } = useBusiness()
  const navigate = useNavigate()
  const [range, setRange] = useState<'7' | '6m'>('7')

  const stats = useMemo(() => {
    const invoices = data.invoices.filter((i) => i.businessId === businessId)
    const sales = invoices.filter((i) => i.type === 'sale' && i.status !== 'canceled')
    const total = (list: typeof invoices) => list.reduce((s, i) => s + invoiceTotals(i).total, 0)

    const now = new Date()
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)
    const startOfPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const inRange = (iso: string, a: Date, b: Date) => {
      const t = new Date(iso).getTime()
      return t >= a.getTime() && t < b.getTime()
    }

    const thisMonth = sales.filter((i) => inRange(i.date, startOfMonth, now))
    const prevMonth = sales.filter((i) => inRange(i.date, startOfPrev, startOfMonth))
    const today = sales.filter((i) => i.date === new Date().toISOString().slice(0, 10))
    const monthDelta = total(prevMonth) > 0 ? ((total(thisMonth) - total(prevMonth)) / total(prevMonth)) * 100 : 0

    const payments = data.payments.filter((p) => p.businessId === businessId)
    const cashIn = payments.filter((p) => p.type === 'receive').reduce((s, p) => s + p.amount, 0)
    const cashOut = payments.filter((p) => p.type === 'pay').reduce((s, p) => s + p.amount, 0)
    const accountsBalance = data.accounts.filter((a) => a.businessId === businessId).reduce((s, a) => s + a.balance, 0)

    const receivables = invoices
      .filter((i) => (i.status === 'unpaid' || i.status === 'partial') && i.type === 'sale')
      .reduce((s, i) => s + invoiceTotals(i).total, 0)

    const days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date()
      d.setDate(d.getDate() - (6 - idx))
      const iso = d.toISOString().slice(0, 10)
      const value = sales.filter((i) => i.date === iso).reduce((s, i) => s + invoiceTotals(i).total, 0)
      return { label: new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'numeric' }).format(d), value }
    })

    const months = Array.from({ length: 6 }, (_, idx) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - idx), 1)
      const next = new Date(now.getFullYear(), now.getMonth() - (4 - idx), 1)
      const value = sales.filter((i) => inRange(i.date, d, next)).reduce((s, i) => s + invoiceTotals(i).total, 0)
      return { label: jalaliMonth(d.toISOString()), value }
    })

    const topProducts = Object.values(
      sales.reduce<Record<string, { label: string; value: number }>>((acc, inv) => {
        inv.items.forEach((it) => {
          acc[it.name] = acc[it.name] ?? { label: it.name, value: 0 }
          acc[it.name].value += it.qty * it.price - it.discount
        })
        return acc
      }, {}),
    )
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)

    const statusCount = (['paid', 'partial', 'unpaid', 'draft'] as InvoiceStatus[]).map((s) => ({
      label: STATUS_LABEL[s],
      value: invoices.filter((i) => i.status === s).length,
      color: s === 'paid' ? '#10b981' : s === 'partial' ? '#f59e0b' : s === 'unpaid' ? '#f43f5e' : '#94a3b8',
    }))

    const recent = [...invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6)
    const lowStock = data.products.filter((p) => p.businessId === businessId && p.stock <= p.minStock).slice(0, 4)
    const upcomingChecks = data.checks
      .filter((c) => c.businessId === businessId && c.status === 'pending')
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3)

    return {
      invoices,
      todayTotal: total(today),
      monthTotal: total(thisMonth),
      monthDelta,
      receivables,
      cash: cashIn - cashOut + accountsBalance * 0,
      accountsBalance,
      cashIn,
      cashOut,
      days,
      months,
      topProducts,
      statusCount,
      recent,
      lowStock,
      upcomingChecks,
    }
  }, [data, businessId])

  const trend = range === '7' ? stats.days : stats.months
  const trendTotal = trend.reduce((s, d) => s + d.value, 0)
  const target = settings.salesTarget || 1

  return (
    <div className="space-y-5">
      <PageHeader
        title={`سلام ${user?.name.split(' ')[0]} 👋`}
        subtitle={`امروز ${jalali(new Date().toISOString())} — خلاصه وضعیت کسب‌وکار شما`}
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportAllExcel()}>
              اکسل کامل
            </Button>
            <Button size="sm" icon="plus" onClick={() => navigate('/invoices/new')}>
              صدور فاکتور
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="فروش امروز" value={money(stats.todayTotal)} hint="مجموع فاکتورهای امروز" icon="invoice" tone="brand" />
        <KpiCard label="فروش این ماه" value={money(stats.monthTotal)} hint="در مقایسه با ماه گذشته" icon="trend" tone="green" delta={stats.monthDelta} />
        <KpiCard
          label="مطالبات وصول‌نشده"
          value={money(stats.receivables)}
          hint={`${num(stats.invoices.filter((i) => i.status === 'unpaid').length)} فاکتور باز`}
          icon="wallet"
          tone="amber"
        />
        <KpiCard
          label="موجودی حساب‌ها"
          value={money(stats.accountsBalance)}
          hint={`دریافت ${shortMoney(stats.cashIn)} / پرداخت ${shortMoney(stats.cashOut)}`}
          icon="card"
          tone="rose"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="روند فروش"
            subtitle={`مجموع ${range === '7' ? '۷ روز' : '۶ ماه'} گذشته: ${money(trendTotal)}`}
            icon="chart"
            action={
              <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
                {(['7', '6m'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className={cn('rounded-md px-2.5 py-1 font-medium transition', range === r ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500')}
                  >
                    {r === '7' ? '۷ روز' : '۶ ماه'}
                  </button>
                ))}
              </div>
            }
          />
          <div className="px-2 pt-4 pb-2 sm:px-3">
            <AreaChart data={trend} height={240} />
          </div>
        </Card>

        <Card>
          <CardHeader title="وضعیت فاکتورها" subtitle="توزیع اسناد فروش" icon="invoice" />
          <div className="p-5">
            <Donut data={stats.statusCount} centerLabel="کل فاکتور" centerValue={num(stats.invoices.length)} size={140} />
            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">هدف فروش ماه</span>
                  <span className="font-semibold text-slate-700">
                    {shortMoney(stats.monthTotal)} / {shortMoney(target)}
                  </span>
                </div>
                <Progress value={(stats.monthTotal / target) * 100} />
              </div>
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">وصول مطالبات</span>
                  <span className="font-semibold text-slate-700">{shortMoney(stats.cashIn)}</span>
                </div>
                <Progress value={(stats.cashIn / (stats.cashIn + stats.receivables || 1)) * 100} tone="green" />
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="آخرین فاکتورها"
            subtitle="۶ سند اخیر فروش و خرید"
            icon="invoice"
            action={
              <Link to="/invoices" className="text-[11px] font-semibold text-brand-600 hover:text-brand-700">
                مشاهده همه
              </Link>
            }
          />
          <TableWrap>
            <thead>
              <tr>
                <Th>شماره</Th>
                <Th>طرف حساب</Th>
                <Th>تاریخ</Th>
                <Th>مبلغ</Th>
                <Th>وضعیت</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {stats.recent.length === 0 && (
                <tr>
                  <Td className="py-8 text-center text-[12px] text-slate-400" >
                    هنوز فاکتوری صادر نشده است.
                  </Td>
                </tr>
              )}
              {stats.recent.map((inv) => {
                const contact = data.contacts.find((c) => c.id === inv.contactId)
                return (
                  <tr key={inv.id} className="transition hover:bg-slate-50/60">
                    <Td className="font-mono text-[12px] font-semibold text-slate-800">{inv.number}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <Avatar name={contact?.name ?? '—'} size="sm" />
                        <span className="text-[12px] font-medium text-slate-700">{contact?.name ?? 'طرف حساب حذف‌شده'}</span>
                      </div>
                    </Td>
                    <Td className="text-[11px] whitespace-nowrap text-slate-500">{jalaliShort(inv.date)}</Td>
                    <Td className="text-[11px] font-semibold whitespace-nowrap sm:text-[12px]">{money(invoiceTotals(inv).total)}</Td>
                    <Td>
                      <Badge tone={statusTone[inv.status]} dot>
                        {STATUS_LABEL[inv.status]}
                      </Badge>
                    </Td>
                    <Td>
                      <Link to={`/invoices/${inv.id}/edit`} className="text-slate-400 transition hover:text-brand-600" aria-label="ویرایش">
                        <Icon name="edit" size={16} />
                      </Link>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </TableWrap>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="پرفروش‌ترین کالاها" subtitle="بر اساس مبلغ فروش" icon="box" />
            <div className="px-4 py-4">
              {stats.topProducts.length ? <BarChart data={stats.topProducts} horizontal /> : <p className="py-4 text-center text-[11px] text-slate-400">داده‌ای نیست</p>}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="هشدار موجودی"
              subtitle="کالاهای نیازمند سفارش"
              icon="alert"
              action={
                <Link to="/products" className="text-[11px] font-semibold text-brand-600">
                  انبار
                </Link>
              }
            />
            <ul className="divide-y divide-slate-50">
              {stats.lowStock.length === 0 && <li className="px-4 py-6 text-center text-[11px] text-slate-400">موجودی همه کالاها مناسب است</li>}
              {stats.lowStock.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium text-slate-700">{p.name}</p>
                    <p className="text-[10px] text-slate-400">
                      حد سفارش: {num(p.minStock)} {p.unit}
                    </p>
                  </div>
                  <Badge tone={p.stock === 0 ? 'rose' : 'amber'}>
                    {num(p.stock)} {p.unit}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="چک‌های نزدیک سررسید" subtitle="۳ مورد بعدی" icon="cheque" />
            <ul className="divide-y divide-slate-50">
              {stats.upcomingChecks.length === 0 && <li className="px-4 py-6 text-center text-[11px] text-slate-400">چکی در انتظار نیست</li>}
              {stats.upcomingChecks.map((c) => {
                const contact = data.contacts.find((x) => x.id === c.contactId)
                return (
                  <li key={c.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <p className="text-[12px] font-medium text-slate-700">{contact?.name ?? '—'}</p>
                      <p className="text-[10px] text-slate-400">سررسید {jalaliShort(c.dueDate)}</p>
                    </div>
                    <div className="text-left">
                      <p className="text-[11px] font-semibold text-slate-800">{shortMoney(c.amount)}</p>
                      <p className="text-[10px] text-slate-400">{c.type === 'received' ? 'دریافتی' : 'پرداختی'}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}
