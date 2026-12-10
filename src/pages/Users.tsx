import { useState } from 'react'
import { useBusiness, useStore } from '../lib/store'
import { Avatar, Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Select, TableWrap, Td, Th, cn } from '../components/ui'
import { Icon } from '../components/icons'
import { relativeLogin, toFaDigits } from '../lib/format'
import { exportExcel } from '../lib/api'
import { ROLE_LABEL, type Role, type User } from '../lib/types'

const assignable: Role[] = ['admin', 'accountant', 'seller', 'viewer']

const roleTone: Record<Role, 'brand' | 'sky' | 'violet' | 'slate' | 'rose'> = {
  superadmin: 'rose',
  admin: 'brand',
  accountant: 'sky',
  seller: 'violet',
  viewer: 'slate',
}

const blank = { name: '', mobile: '', username: '', password: '', role: 'seller' as Role, active: true }

export default function Users() {
  const { data, user, saveUser, deleteUser, toggleUser } = useStore()
  const { businessId } = useBusiness()
  const users = data.users.filter((u) => u.businessId === businessId)

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  const [form, setForm] = useState(blank)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<User | null>(null)

  function openNew() {
    setEditing(null)
    setForm(blank)
    setError('')
    setOpen(true)
  }

  function openEdit(u: User) {
    setEditing(u)
    setForm({ name: u.name, mobile: u.mobile, username: u.username, password: '', role: u.role, active: Boolean(u.active) })
    setError('')
    setOpen(true)
  }

  async function submit() {
    if (!form.name.trim() || !form.mobile.trim() || !form.username.trim()) {
      setError('نام، موبایل و نام کاربری الزامی است.')
      return
    }
    if (!editing && form.password.length < 6) {
      setError('رمز عبور باید حداقل ۶ کاراکتر باشد.')
      return
    }
    if (editing && form.password && form.password.length < 6) {
      setError('رمز عبور جدید باید حداقل ۶ کاراکتر باشد.')
      return
    }
    const payload: Record<string, unknown> = { ...form, businessId }
    if (editing && !form.password) delete payload.password
    const res = await saveUser(payload, editing?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setOpen(false)
  }

  async function confirmDelete() {
    if (!deleting) return
    const res = await deleteUser(deleting.id)
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeleting(null)
  }

  const activeCount = users.filter((u) => u.active).length

  return (
    <div className="space-y-4">
      <PageHeader
        title="مدیریت کاربران"
        subtitle="دسترسی اعضای تیم به بخش‌های مختلف کسب‌وکار را تعیین کنید."
        actions={
          <>
            <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('users', businessId)}>
              اکسل کاربران
            </Button>
            <Button size="sm" icon="user-plus" onClick={openNew}>
              کاربر جدید
            </Button>
          </>
        }
      />

      {error && !open && <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'کل کاربران', value: `${toFaDigits(users.length)} نفر` },
          { label: 'کاربران فعال', value: `${toFaDigits(activeCount)} نفر` },
          { label: 'نقش‌های تعریف‌شده', value: `${toFaDigits(new Set(users.map((u) => u.role)).size)} نقش` },
          { label: 'غیرفعال', value: `${toFaDigits(users.length - activeCount)} نفر` },
        ].map((s) => (
          <Card key={s.label} className="px-4 py-3">
            <p className="text-[10px] text-slate-400">{s.label}</p>
            <p className="mt-1 text-[13px] font-extrabold text-slate-900 sm:text-[14px]">{s.value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="text-[12px] font-semibold text-slate-700">اعضای تیم</p>
          <p className="mt-0.5 text-[10px] text-slate-400">هر نقش دسترسی مشخصی به بخش‌های پنل دارد.</p>
        </div>

        {users.length === 0 ? (
          <EmptyState icon="users" title="کاربری وجود ندارد" description="نخستین عضو تیم را اضافه کنید." />
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <Th>کاربر</Th>
                <Th>نقش</Th>
                <Th>موبایل</Th>
                <Th>آخرین ورود</Th>
                <Th>وضعیت</Th>
                <Th className="text-center">عملیات</Th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="transition hover:bg-slate-50/60">
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={u.name} size="sm" />
                      <div>
                        <p className="text-[12px] font-semibold text-slate-800">
                          {u.name}
                          {u.id === user?.id && <span className="mr-1 text-[9px] text-brand-600">(شما)</span>}
                        </p>
                        <p className="text-[10px] text-slate-400" dir="ltr">
                          @{u.username}
                        </p>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <Badge tone={roleTone[u.role]}>{ROLE_LABEL[u.role]}</Badge>
                  </Td>
                  <Td className="text-[11px]" dir="ltr">
                    {toFaDigits(u.mobile)}
                  </Td>
                  <Td className="text-[11px] text-slate-500">{relativeLogin(u.lastLogin)}</Td>
                  <Td>
                    <button
                      onClick={() => toggleUser(u.id)}
                      disabled={u.id === user?.id || u.role === 'superadmin'}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium ring-1 ring-inset transition disabled:opacity-50',
                        u.active ? 'bg-emerald-50 text-emerald-700 ring-emerald-100' : 'bg-slate-100 text-slate-500 ring-slate-200',
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {u.active ? 'فعال' : 'غیرفعال'}
                    </button>
                  </Td>
                  <Td>
                    <div className="flex items-center justify-center gap-1">
                      <button onClick={() => openEdit(u)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                        <Icon name="edit" size={16} />
                      </button>
                      <button
                        onClick={() => u.id !== user?.id && u.role !== 'superadmin' && setDeleting(u)}
                        disabled={u.id === user?.id || u.role === 'superadmin'}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                        aria-label="حذف"
                      >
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

      <Card>
        <div className="border-b border-slate-100 px-4 py-3">
          <p className="text-[12px] font-semibold text-slate-700">سطوح دسترسی نقش‌ها</p>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { role: 'admin' as Role, items: ['همه بخش‌های کسب‌وکار', 'مدیریت کاربران و تنظیمات', 'حذف و ویرایش اسناد'] },
            { role: 'accountant' as Role, items: ['فاکتور، دریافت و پرداخت', 'چک، اقساط و گزارش‌ها', 'انبار و دسته‌بندی'] },
            { role: 'seller' as Role, items: ['داشبورد و فاکتورها', 'کالاها و طرف حساب‌ها', 'بدون دسترسی مالی'] },
            { role: 'viewer' as Role, items: ['مشاهده داشبورد', 'مشاهده فاکتورها و طرف حساب‌ها', 'بدون امکان ویرایش'] },
          ].map((r) => (
            <div key={r.role} className="rounded-xl border border-slate-200 p-3">
              <Badge tone={roleTone[r.role]}>{ROLE_LABEL[r.role]}</Badge>
              <ul className="mt-2 space-y-1 text-[11px] text-slate-500">
                {r.items.map((i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <Icon name="check" size={13} className="mt-0.5 shrink-0 text-emerald-500" /> {i}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `ویرایش ${editing.name}` : 'افزودن کاربر جدید'}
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
            <Field label="نام و نام خانوادگی" required>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10 focus:outline-none"
              />
            </Field>
          </div>
          <Field label="شماره موبایل" required>
            <input
              dir="ltr"
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
              placeholder="09120000000"
            />
          </Field>
          <Field label="نام کاربری" required>
            <input
              dir="ltr"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label={editing ? 'رمز عبور جدید' : 'رمز عبور'} hint={editing ? 'برای تغییر نکردن، خالی بگذارید.' : 'حداقل ۶ کاراکتر'} required={!editing}>
            <input
              dir="ltr"
              type="text"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none"
            />
          </Field>
          <Field label="نقش">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              {assignable.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="حذف کاربر"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
              انصراف
            </Button>
            <Button variant="danger" size="sm" onClick={confirmDelete}>
              حذف کاربر
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">دسترسی «{deleting?.name}» به‌طور کامل حذف می‌شود.</p>
      </Modal>
    </div>
  )
}
