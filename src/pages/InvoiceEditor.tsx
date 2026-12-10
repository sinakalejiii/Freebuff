import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useBusiness, useStore } from '../lib/store'
import { Button, Card, CardHeader, Field, Modal, PageHeader, Select, TextArea, TextInput } from '../components/ui'
import { Icon } from '../components/icons'
import { daysFromNow, invoiceTotals, money, num } from '../lib/format'
import { INVOICE_TYPE_LABEL, STATUS_LABEL, type InvoiceItem, type InvoiceStatus, type InvoiceType, type PrintOrientation, type PrintSize } from '../lib/types'

const emptyItem: InvoiceItem = { productId: null, name: '', qty: 1, price: 0, discount: 0 }

export default function InvoiceEditor() {
  const { id } = useParams()
  const { data, user, saveInvoice } = useStore()
  const { businessId } = useBusiness()
  const navigate = useNavigate()

  const existing = data.invoices.find((i) => i.id === id)
  const products = data.products.filter((p) => p.businessId === businessId)
  const contacts = data.contacts.filter((c) => c.businessId === businessId)
  const business = data.businesses.find((b) => b.id === businessId)

  const nextNumber = useMemo(() => {
    const nums = data.invoices
      .filter((i) => i.businessId === businessId)
      .map((i) => Number(i.number.replace(/\D/g, '')))
      .filter((n) => Number.isFinite(n))
    const max = nums.length ? Math.max(...nums) : 1000
    return `${business?.invoicePrefix || 'INV'}-${max + 1}`
  }, [data.invoices, businessId, business])

  const [form, setForm] = useState<{
    type: InvoiceType
    number: string
    contactId: string
    date: string
    dueDate: string
    status: InvoiceStatus
    note: string
    taxRate: number
    discount: number
    printSize: PrintSize
    printOrientation: PrintOrientation
    items: InvoiceItem[]
  }>(() =>
    existing
      ? {
          type: existing.type,
          number: existing.number,
          contactId: existing.contactId,
          date: existing.date,
          dueDate: existing.dueDate,
          status: existing.status,
          note: existing.note,
          taxRate: existing.taxRate,
          discount: existing.discount,
          printSize: existing.printSize,
          printOrientation: existing.printOrientation,
          items: existing.items.map((i) => ({ ...i })),
        }
      : {
          type: 'sale',
          number: nextNumber,
          contactId: contacts[0]?.id ?? '',
          date: new Date().toISOString().slice(0, 10),
          dueDate: daysFromNow(30),
          status: 'unpaid',
          note: '',
          taxRate: business?.taxRate ?? 9,
          discount: 0,
          printSize: 'A4',
          printOrientation: 'portrait',
          items: [{ ...emptyItem, productId: products[0]?.id ?? null, name: products[0]?.name ?? '', price: products[0]?.price ?? 0 }],
        },
  )
  const [showProducts, setShowProducts] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const totals = invoiceTotals(form)

  function setItem(index: number, patch: Partial<InvoiceItem>) {
    setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) }))
  }

  function pickProduct(index: number, productId: string) {
    const p = products.find((x) => x.id === productId)
    if (!p) return
    setItem(index, { productId, name: p.name, price: p.price })
  }

  async function save() {
    setError('')
    if (!form.contactId) {
      setError('انتخاب طرف حساب الزامی است.')
      return
    }
    if (form.items.length === 0 || form.items.some((i) => !i.name || i.qty <= 0)) {
      setError('حداقل یک ردیف کالا با تعداد معتبر لازم است.')
      return
    }
    setBusy(true)
    const payload = {
      businessId,
      number: form.number,
      type: form.type,
      contactId: form.contactId,
      date: form.date,
      dueDate: form.dueDate,
      items: form.items,
      discount: Number(form.discount) || 0,
      taxRate: Number(form.taxRate) || 0,
      status: form.status,
      note: form.note,
      printSize: form.printSize,
      printOrientation: form.printOrientation,
    }
    const res = await saveInvoice(payload, existing?.id)
    setBusy(false)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره فاکتور ناموفق بود.')
      return
    }
    navigate('/invoices')
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={existing ? `ویرایش فاکتور ${existing.number}` : 'صدور فاکتور جدید'}
        subtitle={`صادرکننده: ${user?.name} — اطلاعات سند، طرف حساب و ردیف‌های کالا را تکمیل کنید.`}
        actions={
          <>
            <Button variant="outline" size="sm" icon="chevron-start" onClick={() => navigate('/invoices')}>
              بازگشت
            </Button>
            <Button variant="outline" size="sm" icon="plus" onClick={() => setShowProducts(true)}>
              انتخاب از انبار
            </Button>
            <Button size="sm" icon="check" onClick={save} disabled={busy}>
              {busy ? 'در حال ذخیره…' : 'ذخیره فاکتور'}
            </Button>
          </>
        }
      />

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-[12px] text-rose-700 ring-1 ring-rose-100">
          <Icon name="alert" size={16} /> {error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="اطلاعات سند" icon="invoice" />
            <div className="grid gap-3.5 p-4 sm:grid-cols-2">
              <Field label="نوع سند">
                <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as InvoiceType })}>
                  {(Object.keys(INVOICE_TYPE_LABEL) as InvoiceType[]).map((t) => (
                    <option key={t} value={t}>
                      {INVOICE_TYPE_LABEL[t]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="شماره فاکتور">
                <TextInput dir="ltr" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} className="text-left font-mono" />
              </Field>
              <Field label="طرف حساب" required>
                <Select value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value })}>
                  <option value="">انتخاب طرف حساب…</option>
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="وضعیت">
                <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as InvoiceStatus })}>
                  {(Object.keys(STATUS_LABEL) as InvoiceStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="تاریخ صدور">
                <TextInput type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </Field>
              <Field label="تاریخ سررسید">
                <TextInput type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </Field>
              <Field label="اندازه چاپ">
                <Select value={form.printSize} onChange={(e) => setForm({ ...form, printSize: e.target.value as PrintSize })}>
                  <option value="A4">A4</option>
                  <option value="A5">A5</option>
                </Select>
              </Field>
              <Field label="جهت چاپ">
                <Select value={form.printOrientation} onChange={(e) => setForm({ ...form, printOrientation: e.target.value as PrintOrientation })}>
                  <option value="portrait">عمودی</option>
                  <option value="landscape">افقی</option>
                </Select>
              </Field>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="ردیف‌های کالا"
              subtitle={`${num(form.items.length)} ردیف`}
              icon="box"
              action={
                <Button variant="outline" size="sm" icon="plus" onClick={() => setForm((f) => ({ ...f, items: [...f.items, { ...emptyItem }] }))}>
                  افزودن ردیف
                </Button>
              }
            />
            <div className="space-y-3 p-3.5 sm:p-4">
              {form.items.map((item, index) => {
                const product = products.find((p) => p.id === item.productId)
                return (
                  <div key={index} className="rounded-xl border border-slate-200 p-3">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
                      <div className="col-span-2 sm:col-span-5">
                        <label className="mb-1 block text-[10px] text-slate-400">کالا / شرح</label>
                        <TextInput
                          list="product-list"
                          value={item.name}
                          placeholder="نام کالا یا خدمت"
                          onChange={(e) => setItem(index, { name: e.target.value })}
                          className="text-[12px]"
                        />
                        <Select value={item.productId ?? ''} onChange={(e) => pickProduct(index, e.target.value)} className="mt-1.5 py-1.5 text-[11px]">
                          <option value="">انتخاب از لیست انبار…</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} — موجودی {num(p.stock)}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] text-slate-400">تعداد</label>
                        <TextInput
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) => setItem(index, { qty: Number(e.target.value) })}
                          className="py-2 text-center text-[12px]"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[10px] text-slate-400">قیمت واحد (تومان)</label>
                        <TextInput
                          type="number"
                          min={0}
                          value={item.price}
                          onChange={(e) => setItem(index, { price: Number(e.target.value) })}
                          className="py-2 text-[12px]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[10px] text-slate-400">تخفیف</label>
                        <TextInput
                          type="number"
                          min={0}
                          value={item.discount}
                          onChange={(e) => setItem(index, { discount: Number(e.target.value) })}
                          className="py-2 text-[12px]"
                        />
                      </div>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-dashed border-slate-100 pt-2">
                      <span className="text-[11px] text-slate-500">
                        جمع ردیف: <span className="font-semibold text-slate-800">{money(item.qty * item.price - item.discount)}</span>
                        {product && form.type === 'sale' && item.qty > product.stock && (
                          <span className="mr-2 text-[10px] text-amber-600">موجودی کمتر از تعداد است</span>
                        )}
                      </span>
                      <button
                        onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== index) }))}
                        disabled={form.items.length === 1}
                        className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-500 transition hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Icon name="trash" size={13} /> حذف
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card>
            <CardHeader title="توضیحات" icon="edit" />
            <div className="p-4">
              <TextArea
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="توضیحات یا شرایط پرداخت که روی فاکتور چاپ می‌شود…"
              />
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="sticky top-20">
            <CardHeader title="خلاصه مالی" icon="wallet" />
            <div className="space-y-3 p-4">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-slate-500">جمع کل ردیف‌ها</span>
                <span className="font-semibold text-slate-800">{money(totals.subtotal)}</span>
              </div>
              <Field label="تخفیف کل فاکتور (تومان)">
                <TextInput type="number" min={0} value={form.discount} onChange={(e) => setForm({ ...form, discount: Number(e.target.value) })} />
              </Field>
              <Field label="مالیات بر ارزش افزوده (٪)">
                <TextInput type="number" min={0} max={30} value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })} />
              </Field>
              <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-slate-500">مبلغ پس از تخفیف</span>
                  <span className="font-semibold">{money(totals.afterDiscount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">مالیات</span>
                  <span className="font-semibold">{money(totals.tax)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-slate-200 pt-2">
                  <span className="font-semibold text-slate-700">مبلغ نهایی</span>
                  <span className="text-[14px] font-extrabold text-brand-700">{money(totals.total)}</span>
                </div>
              </div>
              <Button className="w-full" icon="check" onClick={save} disabled={busy}>
                ذخیره و ثبت فاکتور
              </Button>
              {existing && (
                <Button variant="outline" className="w-full" icon="print" onClick={() => navigate(`/invoices/${existing.id}/print`)}>
                  پیش‌نمایش، چاپ و PDF
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>

      <datalist id="product-list">
        {products.map((p) => (
          <option key={p.id} value={p.name} />
        ))}
      </datalist>

      <Modal open={showProducts} onClose={() => setShowProducts(false)} title="کالاهای موجود در انبار" size="lg">
        <div className="divide-y divide-slate-100">
          {products.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-slate-800">{p.name}</p>
                <p className="text-[10px] text-slate-400">
                  {p.sku} · موجودی {num(p.stock)} {p.unit}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-700">{money(p.price)}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setForm((f) => ({ ...f, items: [...f.items.filter((i) => i.name), { productId: p.id, name: p.name, price: p.price, qty: 1, discount: 0 }] }))
                    setShowProducts(false)
                  }}
                >
                  افزودن
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  )
}
