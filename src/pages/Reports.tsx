import { useMemo, useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Button, Card, CardHeader, PageHeader, TableWrap, Td, Th, cn } from '../components/ui'
import { AreaChart, BarChart, Donut } from '../components/charts'
import { invoiceTotals, jalaliMonth, money, num, shortMoney } from '../lib/format'
import { exportAllExcel } from '../lib/api'

export default function Reports() {
  const { data } = useStore()
  const { businessId } = useBusiness()
  const [months, setMonths] = useState<6 | 12>(6)

  const stats = useMemo(() => {
    const invoices = data.invoices.filter((i) => i.businessId === businessId && i.status !== 'canceled')
    const sales = invoices.filter((i) => i.type === 'sale')
    const purchases = invoices.filter((i) => i.type === 'purchase')
    const products = data.products.filter((p) => p.businessId === businessId)
    const categories = data.categories.filter((c) => c.businessId === businessId)
    const contacts = data.contacts.filter((c) => c.businessId === businessId)
    const costOf = (productId: string | null) => products.find((p) => p.id === productId)?.cost ?? 0

    const total = (list: typeof invoices) => list.reduce((s, i) => s + invoiceTotals(i).total, 0)
    const profit = (list: typeof invoices) =>
      list.reduce((s, inv) => s + invoiceTotals(inv).total - inv.items.reduce((x, it) => x + costOf(it.productId) * it.qty, 0), 0)

    const now = new Date()
    const buckets = Array.from({ length: months }, (_, idx) => {
      const from = new Date(now.getFullYear(), now.getMonth() - (months - 1 - idx), 1)
      const to = new Date(now.getFullYear(), now.getMonth() - (months - 2 - idx), 1)
      const inRange = (iso: string) => {
        const t = new Date(iso).getTime()
        return t >= from.getTime() && t < to.getTime()
      }
      const s = sales.filter((i) => inRange(i.date))
      const p = purchases.filter((i) => inRange(i.date))
      return { label: jalaliMonth(from.toISOString()), sales: total(s), purchases: total(p), profit: profit(s), count: s.length }
    })

    const byCategory = Object.values(
      sales.reduce<Record<string, { label: string; value: number }>>((acc, inv) => {
        inv.items.forEach((it) => {
          const catId = products.find((p) => p.id === it.productId)?.categoryId
          const cat = categories.find((c) => c.id === catId)
          const parent = cat?.parentId ? categories.find((c) => c.id === cat.parentId) : cat
          const label = parent?.name ?? 'سایر'
          acc[label] = acc[label] ?? { label, value: 0 }
          acc[label].value += it.qty * it.price - it.discount
        })
        return acc
      }, {}),
    ).sort((a, b) => b.value - a.value)

    const topCustomers = Object.values(
      sales.reduce<Record<string, { label: string; value: number; count: number }>>((acc, inv) => {
        const name = contacts.find((c) => c.id === inv.contactId)?.name ?? 'نامشخص'
        acc[name] = acc[name] ?? { label: name, value: 0, count: 0 }
        acc[name].value += invoiceTotals(inv).total
        acc[name].count += 1
        return acc
      }, {}),
    )
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)

    const payments = data.payments.filter((p) => p.businessId === businessId)

    return {
      buckets,
      byCategory,
      topCustomers,
      totalSales: total(sales),
      totalPurchases: total(purchases),
      totalProfit: profit(sales),
      invoices: sales.length,
      avgBasket: total(sales) / (sales.length || 1),
      cashIn: payments.filter((p) => p.type === 'receive').reduce((s, p) => s + p.amount, 0),
      cashOut: payments.filter((p) => p.type === 'pay').reduce((s, p) => s + p.amount, 0),
    }
  }, [data, businessId, months])

  const colors = ['#4f46e5', '#10b981', '#f59e0b', '#f43f5e', '#0ea5e9', '#8b5cf6']

  return (
    <div className="space-y-4">
      <PageHeader
        title="گزارش‌ها و تحلیل"
        subtitle="تصویر دقیق فروش، سود و جریان نقدی بر پایه داده‌های ثبت‌شده."
        actions={
          <>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
              {([6, 12] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMonths(m)}
                  className={cn('rounded-md px-2.5 py-1 font-medium transition', months === m ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500')}
                >
                  {m === 6 ? '۶ ماه' : '۱۲ ماه'}
                </button>
              ))}
            </div>
            <Button size="sm" variant="outline" icon="download" onClick={() => exportAllExcel()}>
              اکسل کامل
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'کل فروش', value: money(stats.totalSales), tone: 'text-brand-700' },
          { label: 'سود ناخالص', value: money(stats.totalProfit), tone: 'text-emerald-600' },
          { label: 'کل خرید', value: money(stats.totalPurchases), tone: 'text-rose-600' },
          { label: 'میانگین هر فاکتور', value: money(stats.avgBasket), tone: 'text-slate-900' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={`mt-1 text-[13px] font-extrabold sm:text-[14px] ${s.tone}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="روند فروش و خرید" subtitle={`${months} ماه گذشته`} icon="chart" />
          <div className="space-y-4 px-2 pt-4 pb-3 sm:px-4">
            <AreaChart data={stats.buckets.map((b) => ({ label: b.label, value: b.sales }))} height={230} />
            <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-600" /> فروش: {money(stats.buckets.reduce((s, b) => s + b.sales, 0))}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> خرید: {money(stats.buckets.reduce((s, b) => s + b.purchases, 0))}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> سود: {money(stats.buckets.reduce((s, b) => s + b.profit, 0))}
              </span>
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="فروش بر اساس دسته" subtitle="سهم هر شاخه از درآمد" icon="box" />
          <div className="p-4">
            {stats.byCategory.length ? (
              <Donut
                data={stats.byCategory.map((c, i) => ({ ...c, color: colors[i % colors.length] }))}
                size={132}
                centerLabel="دسته فعال"
                centerValue={num(stats.byCategory.length)}
              />
            ) : (
              <p className="py-10 text-center text-[11px] text-slate-400">برای نمایش نمودار، فاکتور فروش ثبت کنید.</p>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="مقایسه فروش، خرید و سود" subtitle="به تفکیک ماه" icon="chart" />
          <div className="space-y-4 p-4">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-600">فروش ماهانه</p>
              <BarChart data={stats.buckets.map((b) => ({ label: b.label, value: b.sales }))} height={150} color="#4f46e5" />
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold text-slate-600">سود ماهانه</p>
              <BarChart data={stats.buckets.map((b) => ({ label: b.label, value: b.profit }))} height={150} color="#10b981" />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="مشتریان برتر" subtitle="بر اساس مبلغ خرید" icon="users" />
          <TableWrap className="min-w-0">
            <thead>
              <tr>
                <Th>مشتری</Th>
                <Th>تعداد فاکتور</Th>
                <Th>مبلغ خرید</Th>
              </tr>
            </thead>
            <tbody>
              {stats.topCustomers.map((c) => (
                <tr key={c.label} className="hover:bg-slate-50/60">
                  <Td className="text-[12px] font-medium text-slate-800">{c.label}</Td>
                  <Td className="text-[11px] text-slate-500">{num(c.count)}</Td>
                  <Td className="text-[12px] font-semibold">{money(c.value)}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 p-4">
            <div className="rounded-xl bg-emerald-50 p-3">
              <p className="text-[10px] text-emerald-700">جریان ورودی نقدی</p>
              <p className="mt-0.5 text-[13px] font-extrabold text-emerald-700">{shortMoney(stats.cashIn)}</p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3">
              <p className="text-[10px] text-rose-700">جریان خروجی نقدی</p>
              <p className="mt-0.5 text-[13px] font-extrabold text-rose-700">{shortMoney(stats.cashOut)}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="جدول عملکرد ماهانه" subtitle="فروش، خرید و سود هر ماه" icon="calendar" />
        <TableWrap>
          <thead>
            <tr>
              <Th>ماه</Th>
              <Th>تعداد فاکتور</Th>
              <Th>فروش</Th>
              <Th>خرید</Th>
              <Th>سود</Th>
              <Th>حاشیه سود</Th>
            </tr>
          </thead>
          <tbody>
            {[...stats.buckets].reverse().map((b) => (
              <tr key={b.label} className="hover:bg-slate-50/60">
                <Td className="text-[12px] font-medium text-slate-800">{b.label}</Td>
                <Td className="text-[11px] text-slate-500">{num(b.count)}</Td>
                <Td className="text-[11px] font-semibold">{money(b.sales)}</Td>
                <Td className="text-[11px] text-slate-500">{money(b.purchases)}</Td>
                <Td className="text-[11px] font-semibold text-emerald-600">{money(b.profit)}</Td>
                <Td className="text-[11px] text-slate-500">{b.sales ? `${num((b.profit / b.sales) * 100)}٪` : '—'}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </div>
  )
}
