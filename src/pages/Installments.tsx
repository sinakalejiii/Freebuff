import { useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Progress, Select } from '../components/ui'
import { Icon } from '../components/icons'
import { jalaliShort, money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import type { Installment } from '../lib/types'

const statusMap: Record<Installment['status'], { label: string; tone: 'green' | 'amber' | 'rose' }> = {
  active: { label: 'در حال پرداخت', tone: 'amber' },
  done: { label: 'تسویه شده', tone: 'green' },
  late: { label: 'دارای تأخیر', tone: 'rose' },
}

export default function Installments() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const items = data.installments.filter((i) => i.businessId === businessId)
  const contacts = data.contacts.filter((c) => c.businessId === businessId)

  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({
    contactId: '',
    title: '',
    total: 0,
    count: 6,
    startDate: new Date().toISOString().slice(0, 10),
  })
  const [error, setError] = useState('')

  const contactName = (id: string) => contacts.find((c) => c.id === id)?.name ?? '—'

  function openNew() {
    setForm({ contactId: contacts[0]?.id ?? '', title: '', total: 0, count: 6, startDate: new Date().toISOString().slice(0, 10) })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.title.trim() || form.total <= 0) {
      setError('عنوان و مبلغ کل الزامی است.')
      return
    }
    const res = await save('installments', { ...form, businessId, paidCount: 0, status: 'active' })
    if (!res.ok) {
      setError(res.error ?? 'ثبت ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function payNext(i: Installment) {
    const paidCount = Math.min(i.count, i.paidCount + 1)
    await save('installments', { ...i, paidCount, status: paidCount >= i.count ? 'done' : i.status === 'done' ? 'active' : i.status, businessId }, i.id)
  }

  async function removeItem(id: string) {
    await remove('installments', id)
  }

  const totalOpen = items.filter((i) => i.status !== 'done').reduce((s, i) => s + (i.total * (i.count - i.paidCount)) / i.count, 0)

  return (
    <div className="space-y-4">
      <PageHeader
        title="اقساط و مطالبات"
        subtitle="برنامه‌های فروش اقساطی و پیگیری پرداخت‌ها."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('installments', businessId)}>
              اکسل اقساط
            </Button>
            <Button size="sm" icon="plus" onClick={openNew}>
              برنامه اقساط جدید
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'برنامه‌های فعال', value: `${num(items.filter((i) => i.status !== 'done').length)} مورد` },
          { label: 'مانده اقساط', value: money(totalOpen) },
          { label: 'اقساط معوق', value: `${num(items.filter((i) => i.status === 'late').length)} مورد` },
          { label: 'تسویه‌شده', value: `${num(items.filter((i) => i.status === 'done').length)} مورد` },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className="mt-1 text-[13px] font-extrabold text-slate-900 sm:text-[14px]">{s.value}</p>
          </Card>
        ))}
      </div>

      {items.length === 0 ? (
        <Card>
          <EmptyState icon="calendar" title="برنامه اقساطی وجود ندارد" description="برای فروش‌های اقساطی یک برنامه پرداخت تعریف کنید." />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => {
            const per = i.total / i.count
            const progress = (i.paidCount / i.count) * 100
            return (
              <Card key={i.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[13px] font-bold text-slate-800">{i.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{contactName(i.contactId)}</p>
                  </div>
                  <Badge tone={statusMap[i.status].tone} dot>
                    {statusMap[i.status].label}
                  </Badge>
                </div>

                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">مبلغ کل</span>
                    <span className="font-bold text-slate-800">{money(i.total)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">هر قسط</span>
                    <span className="font-semibold text-brand-700">{money(per)}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500">شروع</span>
                    <span className="text-slate-600">{jalaliShort(i.startDate)}</span>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      {num(i.paidCount)} از {num(i.count)} قسط پرداخت شده
                    </span>
                    <span>{num(progress)}٪</span>
                  </div>
                  <Progress value={progress} tone={i.status === 'late' ? 'rose' : i.status === 'done' ? 'green' : 'brand'} />
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <Button size="sm" variant="outline" className="flex-1" icon="check" disabled={i.status === 'done'} onClick={() => payNext(i)}>
                    ثبت قسط
                  </Button>
                  <button onClick={() => removeItem(i.id)} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" aria-label="حذف">
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="برنامه اقساط جدید"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submit}>
              ایجاد برنامه
            </Button>
          </>
        }
      >
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="عنوان برنامه" required>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                placeholder="مثلاً فروش اقساطی تجهیزات"
              />
            </Field>
          </div>
          <Field label="طرف حساب">
            <Select value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
              <option value="">— انتخاب —</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="تعداد اقساط">
            <input
              type="number"
              min={1}
              value={form.count}
              onChange={(e) => setForm({ ...form, count: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="مبلغ کل (تومان)">
            <input
              type="number"
              value={form.total}
              onChange={(e) => setForm({ ...form, total: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="تاریخ شروع">
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
        </div>
      </Modal>
    </div>
  )
}
