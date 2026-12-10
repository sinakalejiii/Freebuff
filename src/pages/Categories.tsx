import { useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, PageHeader, Select } from '../components/ui'
import { Icon } from '../components/icons'
import { num } from '../lib/format'
import { exportExcel } from '../lib/api'
import type { Category } from '../lib/types'

export default function Categories() {
  const { data, save, remove } = useStore()
  const { businessId } = useBusiness()
  const categories = data.categories.filter((c) => c.businessId === businessId)
  const products = data.products.filter((p) => p.businessId === businessId)
  const parents = categories.filter((c) => !c.parentId)

  const [form, setForm] = useState({ name: '', parentId: '' })
  const [editing, setEditing] = useState<Category | null>(null)
  const [open, setOpen] = useState(false)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [error, setError] = useState('')

  const countOf = (id: string) => products.filter((p) => p.categoryId === id).length

  function openNew(parentId = '') {
    setEditing(null)
    setForm({ name: '', parentId })
    setError('')
    setOpen(true)
  }

  function openEdit(c: Category) {
    setEditing(c)
    setForm({ name: c.name, parentId: c.parentId ?? '' })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.name.trim()) {
      setError('نام دسته الزامی است.')
      return
    }
    if (editing && form.parentId === editing.id) {
      setError('دسته نمی‌تواند والد خودش باشد.')
      return
    }
    const res = await save(
      'categories',
      { name: form.name, parentId: form.parentId || null, businessId },
      editing?.id,
    )
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await remove('categories', deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="دسته‌بندی کالاها"
        subtitle="شاخه‌ها و زیرشاخه‌های محصولات را تعریف و مدیریت کنید."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('categories', businessId)}>
              اکسل دسته‌ها
            </Button>
            <Button size="sm" icon="plus" onClick={() => openNew()}>
              دسته اصلی جدید
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      {parents.length === 0 ? (
        <Card>
          <EmptyState
            icon="filter"
            title="هنوز دسته‌بندی‌ای تعریف نشده"
            description="برای سازمان‌دهی کالاها، نخستین شاخه اصلی و سپس زیرشاخه‌ها را بسازید."
            action={
              <Button size="sm" icon="plus" onClick={() => openNew()}>
                ساخت دسته اصلی
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {parents.map((parent) => {
            const children = categories.filter((c) => c.parentId === parent.id)
            const total = countOf(parent.id) + children.reduce((s, c) => s + countOf(c.id), 0)
            return (
              <Card key={parent.id} className="flex flex-col">
                <CardHeader
                  title={parent.name}
                  subtitle={`${num(total)} کالا در این شاخه`}
                  action={
                    <div className="flex items-center gap-1">
                      <button onClick={() => openNew(parent.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" title="افزودن زیرشاخه" aria-label="افزودن زیرشاخه">
                        <Icon name="plus" size={16} />
                      </button>
                      <button onClick={() => openEdit(parent)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                        <Icon name="edit" size={16} />
                      </button>
                      <button onClick={() => setDeleting(parent)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="حذف">
                        <Icon name="trash" size={16} />
                      </button>
                    </div>
                  }
                />
                <div className="flex-1 p-3">
                  {children.length === 0 ? (
                    <p className="rounded-lg bg-slate-50 px-3 py-4 text-center text-[11px] text-slate-400">زیرشاخه‌ای تعریف نشده است.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {children.map((child) => (
                        <li key={child.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-2.5 py-2">
                          <span className="flex min-w-0 items-center gap-2">
                            <Icon name="chevron-start" size={12} className="shrink-0 text-slate-300" />
                            <span className="truncate text-[12px] text-slate-700">{child.name}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1">
                            <Badge tone="slate">{num(countOf(child.id))} کالا</Badge>
                            <button onClick={() => openEdit(child)} className="rounded p-1 text-slate-400 hover:text-brand-600" aria-label="ویرایش زیرشاخه">
                              <Icon name="edit" size={13} />
                            </button>
                            <button onClick={() => setDeleting(child)} className="rounded p-1 text-slate-400 hover:text-rose-600" aria-label="حذف زیرشاخه">
                              <Icon name="trash" size={13} />
                            </button>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border-t border-slate-100 px-3 py-2">
                  <button onClick={() => openNew(parent.id)} className="flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium text-brand-600 transition hover:bg-brand-50">
                    <Icon name="plus" size={13} /> افزودن زیرشاخه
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
        title={editing ? 'ویرایش دسته' : form.parentId ? 'افزودن زیرشاخه' : 'دسته اصلی جدید'}
        description="دسته‌بندی دو سطحی است: شاخه اصلی و زیرشاخه."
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
        <div className="space-y-3">
          <Field label="نام دسته" required>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
              placeholder="مثلاً لوازم خانگی"
            />
          </Field>
          <Field label="شاخه والد" hint="اگر خالی باشد، دسته اصلی ساخته می‌شود.">
            <Select value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
              <option value="">— دسته اصلی —</option>
              {parents
                .filter((p) => p.id !== editing?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف دسته‌بندی"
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
          آیا از حذف «{deleting?.name}» مطمئن هستید؟ اگر زیرشاخه داشته باشد، ابتدا باید آن‌ها را مدیریت کنید. کالاهای این دسته بدون دسته می‌شوند.
        </p>
      </Modal>
    </div>
  )
}
