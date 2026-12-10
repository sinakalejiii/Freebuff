import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, SearchInput, Select, TableWrap, Td, Th } from '../components/ui'
import { Icon } from '../components/icons'
import { money, num } from '../lib/format'
import { exportExcel } from '../lib/api'
import type { Product } from '../lib/types'

const blank = {
  name: '',
  sku: '',
  categoryId: '' as string | null,
  unit: 'دستگاه',
  price: 0,
  cost: 0,
  stock: 0,
  minStock: 2,
  barcode: '',
  active: true,
}

export default function Products() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const navigate = useNavigate()
  const products = data.products.filter((p) => p.businessId === businessId)
  const categories = data.categories.filter((c) => c.businessId === businessId)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [editing, setEditing] = useState<Product | null>(null)
  const [form, setForm] = useState(blank)
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState<Product | null>(null)
  const [error, setError] = useState('')

  const parents = categories.filter((c) => !c.parentId)

  const categoryName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '—'

  const filtered = products.filter((p) => {
    const matchesQuery =
      !query.trim() || p.name.includes(query) || p.sku.toLowerCase().includes(query.toLowerCase()) || p.barcode.includes(query)
    if (!matchesQuery) return false
    if (category === 'all') return true
    if (p.categoryId === category) return true
    const parent = categories.find((c) => c.id === p.categoryId)?.parentId
    return parent === category
  })

  const inventoryValue = products.reduce((s, p) => s + p.stock * p.cost, 0)
  const lowStock = products.filter((p) => p.stock <= p.minStock)

  function openNew() {
    setEditing(null)
    setForm({ ...blank, sku: `SKU-${Math.floor(Math.random() * 900 + 100)}`, categoryId: categories[0]?.id ?? null })
    setError('')
    setOpen(true)
  }

  function openEdit(p: Product) {
    setEditing(p)
    setForm({
      name: p.name,
      sku: p.sku,
      categoryId: p.categoryId,
      unit: p.unit,
      price: p.price,
      cost: p.cost,
      stock: p.stock,
      minStock: p.minStock,
      barcode: p.barcode,
      active: Boolean(p.active),
    })
    setError('')
    setOpen(true)
  }

  async function saveProduct() {
    if (!form.name.trim()) {
      setError('نام کالا الزامی است.')
      return
    }
    const res = await save('products', { ...form, businessId, categoryId: form.categoryId || null }, editing?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function removeProduct() {
    if (!deleting) return
    const res = await remove('products', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="کالا و انبار"
        subtitle="موجودی، قیمت، بارکد و دسته‌بندی کالاها را مدیریت کنید."
        actions={
          <>
            <Button variant="outline" size="sm" icon="filter" onClick={() => navigate('/categories')}>
              دسته‌بندی‌ها
            </Button>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('products', businessId)}>
              اکسل کالاها
            </Button>
            <Button size="sm" icon="plus" onClick={openNew}>
              کالای جدید
            </Button>
          </>
        }
      />

      {error && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'تعداد کالا', value: `${num(products.length)} قلم`, tone: 'text-slate-900' },
          { label: 'ارزش موجودی (خرید)', value: money(inventoryValue), tone: 'text-brand-700' },
          { label: 'کالاهای کم‌موجود', value: `${num(lowStock.length)} قلم`, tone: 'text-amber-600' },
          { label: 'دسته‌بندی‌ها', value: `${num(categories.length)} مورد`, tone: 'text-emerald-600' },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className={`mt-1 text-[13px] font-extrabold sm:text-[14px] ${s.tone}`}>{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <SearchInput value={query} onChange={setQuery} placeholder="جستجوی نام، کد یا بارکد…" className="sm:w-72" />
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className="sm:w-52">
            <option value="all">همه دسته‌ها</option>
            {parents.map((p) => (
              <optgroup key={p.id} label={p.name}>
                <option value={p.id}>{p.name} (همه)</option>
                {categories
                  .filter((c) => c.parentId === p.id)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {p.name} / {c.name}
                    </option>
                  ))}
              </optgroup>
            ))}
            {categories
              .filter((c) => c.parentId)
              .filter((c) => !parents.some((p) => p.id === c.parentId))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon="box" title="کالایی پیدا نشد" description="عبارت جستجو را تغییر دهید یا کالای جدیدی تعریف کنید." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>کالا</Th>
                <Th>دسته‌بندی</Th>
                <Th>موجودی</Th>
                <Th>قیمت خرید</Th>
                <Th>قیمت فروش</Th>
                <Th>سود واحد</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="transition hover:bg-slate-50/60">
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500">
                        <Icon name="box" size={17} />
                      </span>
                      <div>
                        <p className="text-[12px] font-semibold text-slate-800">{p.name}</p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {p.sku} · {p.barcode}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone="sky">{categoryName(p.categoryId)}</Badge>
                  </Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] font-semibold">{num(p.stock)}</span>
                      <span className="text-[10px] text-slate-400">{p.unit}</span>
                      {p.stock <= p.minStock && <Badge tone={p.stock === 0 ? 'rose' : 'amber'}>{p.stock === 0 ? 'ناموجود' : 'کم'}</Badge>}
                    </div>
                  </Td>
                  <Td className="text-[11px] whitespace-nowrap text-slate-500">{money(p.cost)}</Td>
                  <Td className="text-[11px] font-semibold whitespace-nowrap">{money(p.price)}</Td>
                  <Td className="text-[11px] whitespace-nowrap text-emerald-600">{money(p.price - p.cost)}</Td>
                  <Td>
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => openEdit(p)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                        <Icon name="edit" size={16} />
                      </button>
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
        title={editing ? 'ویرایش کالا' : 'تعریف کالای جدید'}
        description="اطلاعات پایه، دسته‌بندی، قیمت و موجودی کالا را وارد کنید."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={saveProduct}>
              ذخیره کالا
            </Button>
          </>
        }
      >
        {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-[12px] text-rose-700">{error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="نام کالا" required>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
                placeholder="مثلاً یخچال ساید بای ساید"
              />
            </Field>
          </div>
          <Field label="دسته‌بندی">
            <Select value={form.categoryId ?? ''} onChange={(e) => setForm({ ...form, categoryId: e.target.value || null })}>
              <option value="">بدون دسته</option>
              {parents.map((p) => (
                <optgroup key={p.id} label={p.name}>
                  <option value={p.id}>{p.name}</option>
                  {categories
                    .filter((c) => c.parentId === p.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {p.name} / {c.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          </Field>
          <Field label="کد کالا (SKU)">
            <input
              dir="ltr"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="بارکد">
            <input
              dir="ltr"
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="واحد">
            <input
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="قیمت خرید (تومان)">
            <input
              type="number"
              value={form.cost}
              onChange={(e) => setForm({ ...form, cost: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="قیمت فروش (تومان)">
            <input
              type="number"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="موجودی فعلی">
            <input
              type="number"
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="نقطه سفارش">
            <input
              type="number"
              value={form.minStock}
              onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف کالا"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              انصراف
            </Button>
            <Button variant="danger" size="sm" onClick={removeProduct}>
              حذف
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">آیا از حذف «{deleting?.name}» مطمئن هستید؟</p>
      </Modal>
    </div>
  )
}
