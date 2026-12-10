import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useStore } from '../lib/store'
import { Button, Select } from '../components/ui'
import { Icon } from '../components/icons'
import { invoiceTotals, jalali, money, num } from '../lib/format'
import { exportElementToPdf, printArea } from '../lib/export'
import { INVOICE_TYPE_LABEL, STATUS_LABEL, type PrintOrientation, type PrintSize } from '../lib/types'
import * as XLSX from 'xlsx'

export default function InvoicePrint() {
  const { id } = useParams()
  const { data, saveInvoice } = useStore()
  const navigate = useNavigate()
  const invoice = data.invoices.find((i) => i.id === id)
  const business = data.businesses.find((b) => b.id === invoice?.businessId)
  const contact = data.contacts.find((c) => c.id === invoice?.contactId)
  const printRef = useRef<HTMLDivElement>(null)

  const [size, setSize] = useState<PrintSize>(invoice?.printSize ?? 'A4')
  const [orientation, setOrientation] = useState<PrintOrientation>(invoice?.printOrientation ?? 'portrait')
  const [busy, setBusy] = useState<'pdf' | null>(null)
  const [message, setMessage] = useState('')

  if (!invoice) {
    return (
      <div className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <p className="text-sm font-semibold text-slate-700">فاکتور یافت نشد.</p>
          <Button className="mt-4" variant="outline" onClick={() => navigate('/invoices')}>
            بازگشت به فهرست
          </Button>
        </div>
      </div>
    )
  }

  const totals = invoiceTotals(invoice)
  const landscape = orientation === 'landscape'
  const pageWidth = (size === 'A4' ? 210 : 148) * (landscape ? 1.414 : 1)

  async function changePrint(nextSize: PrintSize, nextOrientation: PrintOrientation) {
    setSize(nextSize)
    setOrientation(nextOrientation)
    await saveInvoice({ printSize: nextSize, printOrientation: nextOrientation }, invoice!.id)
  }

  async function handlePdf() {
    if (!printRef.current) return
    setBusy('pdf')
    setMessage('')
    try {
      await exportElementToPdf(printRef.current, `${invoice!.number}.pdf`, size, orientation)
    } catch {
      setMessage('ساخت PDF ناموفق بود؛ از گزینه چاپ استفاده کنید.')
    }
    setBusy(null)
  }

  function handleExcel() {
    const rows = invoice!.items.map((it, i) => ({
      ردیف: i + 1,
      کالا: it.name,
      تعداد: it.qty,
      قیمت_واحد: it.price,
      تخفیف: it.discount,
      جمع: it.qty * it.price - it.discount,
    }))
    rows.push({
      ردیف: 0,
      کالا: 'جمع کل',
      تعداد: 0,
      قیمت_واحد: 0,
      تخفیف: invoice!.discount,
      جمع: totals.total,
    } as never)
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, 'فاکتور')
    XLSX.writeFile(wb, `${invoice!.number}.xlsx`)
  }

  return (
    <div className="min-h-screen bg-slate-100/70 px-2 py-4 sm:px-6 sm:py-8">
      <style>{`@media print { @page { size: ${size} ${orientation}; margin: 6mm; } }`}</style>

      <div className="no-print mx-auto mb-4 flex max-w-[1000px] flex-wrap items-center justify-between gap-2">
        <Button variant="outline" size="sm" icon="chevron-start" onClick={() => navigate('/invoices')}>
          بازگشت
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={size}
            onChange={(e) => changePrint(e.target.value as PrintSize, orientation)}
            className="h-9 w-24 py-1.5 text-[12px]"
            aria-label="اندازه کاغذ"
          >
            <option value="A4">A4</option>
            <option value="A5">A5</option>
          </Select>
          <Select
            value={orientation}
            onChange={(e) => changePrint(size, e.target.value as PrintOrientation)}
            className="h-9 w-28 py-1.5 text-[12px]"
            aria-label="جهت کاغذ"
          >
            <option value="portrait">عمودی</option>
            <option value="landscape">افقی</option>
          </Select>
          <Button variant="outline" size="sm" icon="edit" onClick={() => navigate(`/invoices/${invoice.id}/edit`)}>
            ویرایش
          </Button>
          <Button variant="outline" size="sm" icon="download" onClick={handleExcel}>
            اکسل
          </Button>
          <Button variant="secondary" size="sm" icon="download" onClick={handlePdf} disabled={busy === 'pdf'}>
            {busy === 'pdf' ? 'در حال ساخت…' : 'PDF'}
          </Button>
          <Button size="sm" icon="print" onClick={() => printArea(size, orientation)}>
            چاپ
          </Button>
        </div>
      </div>

      {message && <p className="mx-auto mb-3 max-w-[1000px] rounded-lg bg-amber-50 px-3 py-2 text-center text-[11px] text-amber-700">{message}</p>}

      <div
        ref={printRef}
        className="print-area mx-auto overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200 print:rounded-none print:shadow-none print:ring-0"
        style={{ width: `${pageWidth}mm`, maxWidth: '100%' }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl text-white" style={{ backgroundColor: business?.color ?? '#4f46e5' }}>
              <Icon name="invoice" size={22} />
            </span>
            <div>
              <p className="text-[15px] font-extrabold text-slate-900">{business?.name}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{business?.address}</p>
              <p className="text-[10px] text-slate-500" dir="ltr">
                {business?.phone} · {business?.email}
              </p>
            </div>
          </div>
          <div className="text-left">
            <p className="text-[13px] font-bold text-slate-800">{INVOICE_TYPE_LABEL[invoice.type]}</p>
            <p className="font-mono text-[11px] text-slate-500">{invoice.number}</p>
            <p className="mt-1 inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">{STATUS_LABEL[invoice.status]}</p>
          </div>
        </div>

        <div className="grid gap-4 border-b border-slate-200 px-5 py-3 sm:grid-cols-2 sm:px-7">
          <div>
            <p className="mb-1 text-[9px] font-semibold text-slate-400">طرف حساب</p>
            <p className="text-[12px] font-semibold text-slate-800">{contact?.name ?? '—'}</p>
            {contact?.phone && (
              <p className="text-[10px] text-slate-500" dir="ltr">
                {contact.phone}
              </p>
            )}
            {contact?.address && <p className="text-[10px] text-slate-500">{contact.address}</p>}
            {contact?.taxId && <p className="text-[10px] text-slate-500">کد اقتصادی: {contact.taxId}</p>}
          </div>
          <div className="sm:text-left">
            <div className="space-y-0.5 text-[10px]">
              <p>
                <span className="text-slate-400">تاریخ صدور: </span>
                <span className="font-medium text-slate-700">{jalali(invoice.date)}</span>
              </p>
              <p>
                <span className="text-slate-400">سررسید: </span>
                <span className="font-medium text-slate-700">{jalali(invoice.dueDate)}</span>
              </p>
              <p>
                <span className="text-slate-400">صادرکننده: </span>
                <span className="font-medium text-slate-700">{invoice.createdBy}</span>
              </p>
              <p>
                <span className="text-slate-400">کد اقتصادی: </span>
                <span className="font-medium text-slate-700">{business?.economicCode}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto px-5 py-3 sm:px-7">
          <p className="mb-1 text-[9px] text-slate-400">مبالغ به تومان است.</p>
          <table className="w-full min-w-[320px] text-right text-[10px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5 font-medium">#</th>
                <th className="py-1.5 font-medium">شرح کالا / خدمات</th>
                <th className="py-1.5 text-center font-medium">تعداد</th>
                <th className="py-1.5 text-left font-medium">قیمت واحد</th>
                <th className="hidden py-1.5 text-left font-medium sm:table-cell">تخفیف</th>
                <th className="py-1.5 text-left font-medium">جمع</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item, i) => (
                <tr key={`${item.name}-${i}`} className="border-b border-slate-100">
                  <td className="py-2 text-slate-400">{num(i + 1)}</td>
                  <td className="py-2 font-medium text-slate-800">{item.name}</td>
                  <td className="py-2 text-center">{num(item.qty)}</td>
                  <td className="py-2 text-left whitespace-nowrap" dir="ltr">
                    {num(item.price)}
                  </td>
                  <td className="hidden py-2 text-left whitespace-nowrap sm:table-cell" dir="ltr">
                    {num(item.discount)}
                  </td>
                  <td className="py-2 text-left font-semibold whitespace-nowrap" dir="ltr">
                    {num(item.qty * item.price - item.discount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-between gap-4 border-t border-slate-200 px-5 py-3 sm:px-7">
          <div className="max-w-xs text-[9px] leading-5 text-slate-500">
            {invoice.note && (
              <>
                <p className="mb-1 font-semibold text-slate-600">توضیحات</p>
                <p>{invoice.note}</p>
              </>
            )}
            <p className="mt-2">این سند به‌صورت رایانه‌ای صادر شده و بدون مهر و امضا معتبر است.</p>
          </div>
          <div className="w-full max-w-[210px] space-y-1 text-[10px]">
            <div className="flex justify-between">
              <span className="text-slate-500">جمع کل</span>
              <span className="font-medium">{money(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">تخفیف</span>
              <span className="font-medium">{money(invoice.discount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">مالیات ({num(invoice.taxRate)}٪)</span>
              <span className="font-medium">{money(totals.tax)}</span>
            </div>
            <div className="mt-1 flex justify-between border-t border-slate-300 pt-1.5">
              <span className="font-bold text-slate-800">مبلغ قابل پرداخت</span>
              <span className="font-extrabold text-brand-700">{money(totals.total)}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 border-t border-slate-200 px-5 py-5 text-center text-[9px] text-slate-400 sm:px-7">
          <div>
            <p className="mb-7">مهر و امضای فروشنده</p>
            <div className="mx-auto w-28 border-t border-dashed border-slate-300" />
          </div>
          <div>
            <p className="mb-7">مهر و امضای خریدار</p>
            <div className="mx-auto w-28 border-t border-dashed border-slate-300" />
          </div>
        </div>
      </div>

      <p className="no-print mx-auto mt-3 max-w-[1000px] text-center text-[10px] text-slate-400">
        اندازه فعلی: {size} — {landscape ? 'افقی' : 'عمودی'} · این تنظیمات روی فاکتور ذخیره می‌شود.
      </p>
    </div>
  )
}
