import { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  TableWrap,
  Tabs,
  Td,
  Th,
  Toggle,
  cn,
} from '../components/ui'
import { Icon } from '../components/icons'
import { BarChart, Donut } from '../components/charts'
import { invoiceTotals, money, num, relativeLogin, shortMoney, toFaDigits } from '../lib/format'
import { downloadFile, exportAllExcel, exportExcel } from '../lib/api'
import { ACCOUNT_TYPE_LABEL, CONTACT_ROLE_LABEL, PLAN_LABEL, ROLE_LABEL, type AccountType, type Business, type ContactRole, type Plan, type Role, type User } from '../lib/types'
import { BUSINESS_PLANS, PLAN_PRICE } from '../lib/plans'
import MoadianAdmin from '../components/MoadianAdmin'

type Tab = 'overview' | 'users' | 'businesses' | 'contacts' | 'accounts' | 'categories' | 'products' | 'moadian' | 'logs' | 'system'

const roleTone: Record<Role, 'rose' | 'brand' | 'sky' | 'violet' | 'slate'> = {
  superadmin: 'rose',
  admin: 'brand',
  accountant: 'sky',
  seller: 'violet',
  viewer: 'slate',
}

const allRoles: Role[] = ['superadmin', 'admin', 'accountant', 'seller', 'viewer']

const emptyUser = {
  name: '',
  mobile: '',
  username: '',
  password: '',
  role: 'admin' as Role,
  businessId: '',
  active: true,
  note: '',
}

const emptyBusiness = {
  name: '',
  owner: '',
  phone: '',
  email: '',
  address: '',
  economicCode: '',
  plan: 'trial' as Plan,
  active: true,
  color: '#4f46e5',
  invoicePrefix: 'INV',
  taxRate: 9,
}

type Row = Record<string, unknown>

export default function Admin() {
  const { data, user, settings, save, remove, saveUser, deleteUser, toggleUser, saveBusiness, toggleBusiness, deleteBusiness, updateSettings } = useStore()
  const [tab, setTab] = useState<Tab>('overview')
  const [scope, setScope] = useState('')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')

  const [userModal, setUserModal] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [userForm, setUserForm] = useState(emptyUser)
  const [deletingUser, setDeletingUser] = useState<User | null>(null)

  const [bizModal, setBizModal] = useState(false)
  const [editingBiz, setEditingBiz] = useState<Business | null>(null)
  const [bizForm, setBizForm] = useState(emptyBusiness)
  const [deletingBiz, setDeletingBiz] = useState<Business | null>(null)

  const [rowModal, setRowModal] = useState(false)
  const [rowResource, setRowResource] = useState<'contacts' | 'accounts' | 'categories' | 'products'>('contacts')
  const [editingRow, setEditingRow] = useState<Row | null>(null)
  const [rowForm, setRowForm] = useState<Row>({})
  const [deletingRow, setDeletingRow] = useState<{ resource: string; row: Row } | null>(null)

  const [platform, setPlatform] = useState({
    siteName: settings.siteName,
    tagline: settings.tagline,
    supportPhone: settings.supportPhone,
    defaultTaxRate: settings.defaultTaxRate,
    salesTarget: settings.salesTarget,
  })
  const [savedPlatform, setSavedPlatform] = useState(false)

  const scopeId = scope || data.businesses[0]?.id || ''
  const businessName = (id: string | null | undefined) => data.businesses.find((b) => b.id === id)?.name ?? '—'
  const businessUsers = (id: string) => data.users.filter((u) => u.businessId === id)

  const stats = useMemo(() => {
    const revenue = data.invoices.filter((i) => i.status !== 'canceled').reduce((s, i) => s + invoiceTotals(i).total, 0)
    return {
      users: data.users.length,
      activeUsers: data.users.filter((u) => u.active).length,
      businesses: data.businesses.length,
      activeBusinesses: data.businesses.filter((b) => b.active).length,
      invoices: data.invoices.length,
      revenue,
      mrr: data.businesses.filter((b) => b.active).reduce((s, b) => s + PLAN_PRICE[b.plan], 0),
      documents: data.invoices.length + data.payments.length + data.checks.length,
      contacts: data.contacts.length,
      products: data.products.length,
      accounts: data.accounts.length,
      categories: data.categories.length,
    }
  }, [data])

  const revenueByBusiness = data.businesses.map((b) => ({
    label: b.name,
    value: data.invoices.filter((i) => i.businessId === b.id && i.status !== 'canceled').reduce((s, i) => s + invoiceTotals(i).total, 0),
  }))

  const roleDistribution = allRoles
    .map((r, i) => ({
      label: ROLE_LABEL[r],
      value: data.users.filter((u) => u.role === r).length,
      color: ['#f43f5e', '#4f46e5', '#0ea5e9', '#8b5cf6', '#94a3b8'][i],
    }))
    .filter((r) => r.value > 0)

  const filteredUsers = data.users
    .filter((u) => (scope ? u.businessId === scope : true))
    .filter((u) => !query.trim() || u.name.includes(query) || u.mobile.includes(query) || u.username.toLowerCase().includes(query.toLowerCase()))

  /* --------------------------------- users -------------------------------- */

  function openNewUser() {
    setEditingUser(null)
    setUserForm({ ...emptyUser, businessId: scopeId })
    setError('')
    setUserModal(true)
  }

  function openEditUser(u: User) {
    setEditingUser(u)
    setUserForm({
      name: u.name,
      mobile: u.mobile,
      username: u.username,
      password: '',
      role: u.role,
      businessId: u.businessId ?? '',
      active: Boolean(u.active),
      note: u.note ?? '',
    })
    setError('')
    setUserModal(true)
  }

  async function submitUser() {
    setError('')
    if (!userForm.name.trim() || !userForm.mobile.trim() || !userForm.username.trim()) {
      setError('نام، موبایل و نام کاربری الزامی است.')
      return
    }
    if (!editingUser && userForm.password.length < 6) {
      setError('رمز عبور باید حداقل ۶ کاراکتر باشد.')
      return
    }
    if (!userForm.businessId && userForm.role !== 'superadmin') {
      setError('برای نقش‌های کسب‌وکار، کسب‌وکار را انتخاب کنید.')
      return
    }
    const payload: Record<string, unknown> = { ...userForm }
    if (editingUser && !userForm.password) delete payload.password
    const res = await saveUser(payload, editingUser?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setUserModal(false)
  }

  /* ------------------------------ businesses ----------------------------- */

  function openNewBiz() {
    setEditingBiz(null)
    setBizForm(emptyBusiness)
    setError('')
    setBizModal(true)
  }

  function openEditBiz(b: Business) {
    setEditingBiz(b)
    setBizForm({
      name: b.name,
      owner: b.owner,
      phone: b.phone,
      email: b.email,
      address: b.address,
      economicCode: b.economicCode,
      plan: b.plan,
      active: Boolean(b.active),
      color: b.color,
      invoicePrefix: b.invoicePrefix,
      taxRate: b.taxRate,
    })
    setError('')
    setBizModal(true)
  }

  async function submitBiz() {
    if (!bizForm.name.trim()) {
      setError('نام کسب‌وکار الزامی است.')
      return
    }
    const res = await saveBusiness(bizForm, editingBiz?.id)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setBizModal(false)
  }

  /* ---------------------------- generic rows ----------------------------- */

  const rowConfig = useMemo(() => {
    const categoriesOf = (bid: string) => data.categories.filter((c) => c.businessId === bid)
    return {
      contacts: {
        label: 'طرف حساب',
        title: 'طرف حساب‌ها',
        resource: 'contacts',
        fields: [
          { key: 'name', label: 'نام', type: 'text' as const, required: true },
          { key: 'kind', label: 'نوع شخص', type: 'select' as const, options: [{ value: 'person', label: 'حقیقی' }, { value: 'company', label: 'حقوقی' }] },
          { key: 'role', label: 'نقش', type: 'select' as const, options: (Object.keys(CONTACT_ROLE_LABEL) as ContactRole[]).map((r) => ({ value: r, label: CONTACT_ROLE_LABEL[r] })) },
          { key: 'phone', label: 'موبایل / تلفن', type: 'text' as const },
          { key: 'email', label: 'ایمیل', type: 'text' as const },
          { key: 'taxId', label: 'کد اقتصادی', type: 'text' as const },
          { key: 'address', label: 'آدرس', type: 'textarea' as const },
        ],
        table: (_rows: Row[]) => [
          { header: 'نام', render: (r: Row) => String(r.name) },
          { header: 'نوع', render: (r: Row) => (r.kind === 'company' ? 'حقوقی' : 'حقیقی') },
          { header: 'نقش', render: (r: Row) => CONTACT_ROLE_LABEL[r.role as ContactRole] },
          { header: 'موبایل', render: (r: Row) => String(r.phone || '—') },
          { header: 'کسب‌وکار', render: (r: Row) => businessName(r.businessId as string) },
        ],
      },
      accounts: {
        label: 'حساب',
        title: 'حساب‌ها',
        resource: 'accounts',
        fields: [
          { key: 'name', label: 'نام حساب', type: 'text' as const, required: true },
          { key: 'type', label: 'نوع', type: 'select' as const, options: (Object.keys(ACCOUNT_TYPE_LABEL) as AccountType[]).map((t) => ({ value: t, label: ACCOUNT_TYPE_LABEL[t] })) },
          { key: 'bank', label: 'بانک', type: 'text' as const },
          { key: 'number', label: 'شماره حساب', type: 'text' as const },
          { key: 'balance', label: 'موجودی اولیه', type: 'number' as const },
          { key: 'note', label: 'توضیحات', type: 'text' as const },
          { key: 'active', label: 'فعال', type: 'toggle' as const },
        ],
        table: (_rows: Row[]) => [
          { header: 'نام', render: (r: Row) => String(r.name) },
          { header: 'نوع', render: (r: Row) => ACCOUNT_TYPE_LABEL[r.type as AccountType] },
          { header: 'بانک', render: (r: Row) => String(r.bank || '—') },
          { header: 'موجودی', render: (r: Row) => money(Number(r.balance)) },
          { header: 'کسب‌وکار', render: (r: Row) => businessName(r.businessId as string) },
        ],
      },
      categories: {
        label: 'دسته',
        title: 'دسته‌بندی محصولات',
        resource: 'categories',
        fields: (bid: string) => [
          { key: 'name', label: 'نام دسته', type: 'text' as const, required: true },
          {
            key: 'parentId',
            label: 'شاخه والد',
            type: 'select' as const,
            options: [{ value: '', label: '— دسته اصلی —' }, ...categoriesOf(bid).filter((c) => !c.parentId).map((c) => ({ value: c.id, label: c.name }))],
          },
        ],
        table: (_rows: Row[]) => [
          { header: 'نام', render: (r: Row) => String(r.name) },
          {
            header: 'والد',
            render: (r: Row) => (r.parentId ? String(data.categories.find((c) => c.id === r.parentId)?.name ?? '—') : 'شاخه اصلی'),
          },
          { header: 'سطح', render: (r: Row) => (r.parentId ? 'زیرشاخه' : 'شاخه') },
          { header: 'کسب‌وکار', render: (r: Row) => businessName(r.businessId as string) },
        ],
      },
      products: {
        label: 'کالا',
        title: 'کالاها و انبار',
        resource: 'products',
        fields: (bid: string) => [
          { key: 'name', label: 'نام کالا', type: 'text' as const, required: true },
          {
            key: 'categoryId',
            label: 'دسته‌بندی',
            type: 'select' as const,
            options: [{ value: '', label: 'بدون دسته' }, ...categoriesOf(bid).map((c) => ({ value: c.id, label: c.parentId ? `↳ ${c.name}` : c.name }))],
          },
          { key: 'sku', label: 'کد کالا', type: 'text' as const },
          { key: 'barcode', label: 'بارکد', type: 'text' as const },
          { key: 'unit', label: 'واحد', type: 'text' as const },
          { key: 'price', label: 'قیمت فروش', type: 'number' as const },
          { key: 'cost', label: 'قیمت خرید', type: 'number' as const },
          { key: 'stock', label: 'موجودی', type: 'number' as const },
          { key: 'minStock', label: 'نقطه سفارش', type: 'number' as const },
        ],
        table: (_rows: Row[]) => [
          { header: 'نام', render: (r: Row) => String(r.name) },
          { header: 'دسته', render: (r: Row) => String(data.categories.find((c) => c.id === r.categoryId)?.name ?? '—') },
          { header: 'موجودی', render: (r: Row) => num(Number(r.stock)) },
          { header: 'فروش', render: (r: Row) => money(Number(r.price)) },
          { header: 'کسب‌وکار', render: (r: Row) => businessName(r.businessId as string) },
        ],
      },
    }
  }, [data])

  function rowsFor(resource: 'contacts' | 'accounts' | 'categories' | 'products'): Row[] {
    const list = (data[resource] as unknown as Row[]).filter((r) => scopeId && r.businessId === scopeId)
    if (!query.trim()) return list
    return list.filter((r) => Object.values(r).some((v) => String(v).includes(query)))
  }

  function openNewRow(resource: 'contacts' | 'accounts' | 'categories' | 'products') {
    setRowResource(resource)
    setEditingRow(null)
    const cfg = rowConfig[resource]
    const fields = typeof cfg.fields === 'function' ? cfg.fields(scopeId) : cfg.fields
    const initial: Row = {}
    fields.forEach((f) => {
      initial[f.key] = f.type === 'toggle' ? true : f.type === 'number' ? 0 : f.options?.[0]?.value ?? ''
    })
    setRowForm(initial)
    setError('')
    setRowModal(true)
  }

  function openEditRow(resource: 'contacts' | 'accounts' | 'categories' | 'products', row: Row) {
    setRowResource(resource)
    setEditingRow(row)
    setRowForm({ ...row })
    setError('')
    setRowModal(true)
  }

  async function submitRow() {
    const cfg = rowConfig[rowResource]
    const fields = typeof cfg.fields === 'function' ? cfg.fields(scopeId) : cfg.fields
    const requiredMissing = fields.some((f) => f.required && !String(rowForm[f.key] ?? '').trim())
    if (requiredMissing) {
      setError('نام الزامی است.')
      return
    }
    const payload: Record<string, unknown> = { ...rowForm, businessId: scopeId }
    Object.keys(payload).forEach((k) => {
      if (k === 'parentId' || k === 'categoryId') payload[k] = payload[k] || null
    })
    const res = await save(cfg.resource, payload, editingRow ? String(editingRow.id) : null)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setRowModal(false)
  }

  async function confirmDeleteRow() {
    if (!deletingRow) return
    const res = await remove(deletingRow.resource, String(deletingRow.row.id))
    if (!res.ok) setError(res.error ?? 'حذف ناموفق بود.')
    setDeletingRow(null)
  }

  async function savePlatform() {
    const res = await updateSettings(platform)
    if (!res.ok) {
      setError(res.error ?? 'ذخیره ناموفق بود.')
      return
    }
    setSavedPlatform(true)
    window.setTimeout(() => setSavedPlatform(false), 2500)
  }

  const message = error && (
    <div className="rounded-xl bg-rose-50 px-4 py-2.5 text-[12px] text-rose-700 ring-1 ring-rose-100">{error}</div>
  )

  function resourceTab(resource: 'contacts' | 'accounts' | 'categories' | 'products') {
    const cfg = rowConfig[resource]
    const rows = rowsFor(resource)
    const columns = cfg.table(rows)
    return (
      <div className="animate-fade-up space-y-4">
        {message}
        <Card>
          <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 lg:flex-row lg:items-center lg:justify-between lg:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Select value={scopeId} onChange={(e) => setScope(e.target.value)} className="sm:w-52">
                {data.businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <SearchInput value={query} onChange={setQuery} placeholder="جستجو…" className="sm:w-52" />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel(resource, scopeId)}>
                اکسل
              </Button>
              <Button size="sm" icon="plus" onClick={() => openNewRow(resource)}>
                {cfg.label} جدید
              </Button>
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState icon="info" title={`${cfg.title} خالی است`} description="برای این کسب‌وکار موردی ثبت نشده است." />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  {columns.map((c) => (
                    <Th key={c.header}>{c.header}</Th>
                  ))}
                  <Th className="text-center">مدیریت</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={String(r.id)} className="transition hover:bg-slate-50/60">
                    {columns.map((c) => (
                      <Td key={c.header} className="text-[11px] whitespace-nowrap">
                        {c.render(r)}
                      </Td>
                    ))}
                    <Td>
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => openEditRow(resource, r)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                          <Icon name="edit" size={16} />
                        </button>
                        <button
                          onClick={() => setDeletingRow({ resource: cfg.resource, row: r })}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
      </div>
    )
  }

  const tabItems = [
    { id: 'overview' as Tab, label: 'نمای کلی' },
    { id: 'users' as Tab, label: 'کاربران', count: data.users.length },
    { id: 'businesses' as Tab, label: 'کسب‌وکارها', count: data.businesses.length },
    { id: 'contacts' as Tab, label: 'طرف حساب‌ها', count: data.contacts.length },
    { id: 'accounts' as Tab, label: 'حساب‌ها', count: data.accounts.length },
    { id: 'categories' as Tab, label: 'دسته‌بندی‌ها', count: data.categories.length },
    { id: 'products' as Tab, label: 'کالاها', count: data.products.length },
    { id: 'moadian' as Tab, label: 'سامانه مودیان' },
    { id: 'logs' as Tab, label: 'فعالیت‌ها' },
    { id: 'system' as Tab, label: 'تنظیمات سیستم' },
  ]

  return (
    <div className="space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-slate-900 via-brand-900 to-brand-700 p-5 text-white sm:p-6">
        <div className="absolute -top-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur">
              <Icon name="lock" size={24} />
            </span>
            <div>
              <h1 className="text-lg font-extrabold">پنل ادمین کل {settings.siteName}</h1>
              <p className="mt-0.5 text-[11px] text-white/70">مدیریت کامل پلتفرم، کسب‌وکارها، کاربران، حساب‌ها و کالاها — {user?.name}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] ring-1 ring-white/15 backdrop-blur">
              {num(stats.activeUsers)} کاربر فعال از {num(stats.users)}
            </span>
            <span className="rounded-lg bg-emerald-400/20 px-2.5 py-1 text-[11px] text-emerald-100 ring-1 ring-emerald-300/30">وضعیت سرویس: پایدار</span>
          </div>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="p-2 sm:p-2.5">
          <Tabs value={tab} onChange={setTab} items={tabItems} />
        </div>
      </Card>

      {tab === 'overview' && (
        <div className="animate-fade-up space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'کل کاربران', value: `${num(stats.users)} نفر`, sub: `${num(stats.activeUsers)} فعال`, icon: 'users' as const },
              { label: 'کسب‌وکارها', value: `${num(stats.businesses)} مجموعه`, sub: `${num(stats.activeBusinesses)} فعال`, icon: 'store' as const },
              { label: 'گردش مالی پلتفرم', value: money(stats.revenue), sub: `${num(stats.invoices)} فاکتور`, icon: 'wallet' as const },
              { label: 'درآمد ماهانه (MRR)', value: money(stats.mrr), sub: 'بر اساس پلن اشتراک', icon: 'trend' as const },
            ].map((s) => (
              <Card key={s.label} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[10px] text-slate-400">{s.label}</p>
                    <p className="mt-1.5 text-[14px] font-extrabold text-slate-900 sm:text-[15px]">{s.value}</p>
                    <p className="mt-1 text-[10px] text-slate-400">{s.sub}</p>
                  </div>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600">
                    <Icon name={s.icon} size={17} />
                  </span>
                </div>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader title="گردش مالی کسب‌وکارها" subtitle="مجموع مبلغ فاکتورهای صادرشده" icon="chart" />
              <div className="space-y-4 p-4">
                <BarChart data={revenueByBusiness} horizontal />
                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
                  {[
                    ['طرف حساب‌ها', stats.contacts],
                    ['کالاها', stats.products],
                    ['حساب‌ها', stats.accounts],
                    ['دسته‌بندی‌ها', stats.categories],
                  ].map(([label, value]) => (
                    <div key={label as string}>
                      <p className="text-[10px] text-slate-400">{label}</p>
                      <p className="mt-0.5 text-[13px] font-bold text-slate-800">{num(value as number)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader title="ترکیب نقش کاربران" icon="shield" />
              <div className="p-4">
                <Donut data={roleDistribution} size={132} centerLabel="کل کاربران" centerValue={num(stats.users)} />
              </div>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader title="آخرین ورود کاربران" subtitle="۵ کاربر اخیر" icon="users" />
              <ul className="divide-y divide-slate-50">
                {[...data.users]
                  .sort((a, b) => (b.lastLogin ?? '').localeCompare(a.lastLogin ?? ''))
                  .slice(0, 5)
                  .map((u) => (
                    <li key={u.id} className="flex items-center gap-3 px-4 py-2.5">
                      <Avatar name={u.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-medium text-slate-800">{u.name}</p>
                        <p className="truncate text-[10px] text-slate-400">
                          {ROLE_LABEL[u.role]} · {businessName(u.businessId)}
                        </p>
                      </div>
                      <span className="text-[10px] whitespace-nowrap text-slate-400">{relativeLogin(u.lastLogin)}</span>
                    </li>
                  ))}
              </ul>
            </Card>

            <Card>
              <CardHeader title="گزارش فعالیت‌های اخیر" icon="clock" />
              <ul className="divide-y divide-slate-50">
                {data.logs.slice(0, 6).map((l) => (
                  <li key={l.id} className="flex items-start gap-2.5 px-4 py-2.5">
                    <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-500">
                      <Icon name="info" size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] leading-5 text-slate-700">
                        <span className="font-semibold">{l.userName}</span> {l.action}
                      </p>
                      <p className="text-[10px] text-slate-400">{relativeLogin(l.at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="animate-fade-up space-y-4">
          {message}
          <Card>
            <div className="flex flex-col gap-2 border-b border-slate-100 p-3.5 lg:flex-row lg:items-center lg:justify-between lg:p-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <SearchInput value={query} onChange={setQuery} placeholder="جستجوی نام، موبایل یا نام کاربری…" className="sm:w-60" />
                <Select value={scope} onChange={(e) => setScope(e.target.value)} className="sm:w-48">
                  <option value="">همه کسب‌وکارها</option>
                  {data.businesses.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('users')}>
                  اکسل
                </Button>
                <Button size="sm" icon="user-plus" onClick={openNewUser}>
                  کاربر جدید
                </Button>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <EmptyState icon="users" title="کاربری یافت نشد" description="فیلترها را تغییر دهید یا کاربر جدیدی بسازید." />
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>کاربر</Th>
                    <Th>نقش</Th>
                    <Th>کسب‌وکار</Th>
                    <Th>موبایل</Th>
                    <Th>آخرین ورود</Th>
                    <Th>وضعیت</Th>
                    <Th className="text-center">مدیریت</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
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
                      <Td className="max-w-[140px] truncate text-[11px] text-slate-500">{businessName(u.businessId)}</Td>
                      <Td className="font-mono text-[11px]" dir="ltr">
                        {toFaDigits(u.mobile)}
                      </Td>
                      <Td className="text-[10px] whitespace-nowrap text-slate-400">{relativeLogin(u.lastLogin)}</Td>
                      <Td>
                        <button
                          onClick={() => toggleUser(u.id)}
                          disabled={u.id === user?.id}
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
                          <button onClick={() => openEditUser(u)} className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-600" aria-label="ویرایش">
                            <Icon name="edit" size={16} />
                          </button>
                          <button
                            onClick={() => u.id !== user?.id && setDeletingUser(u)}
                            disabled={u.id === user?.id}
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
        </div>
      )}

      {tab === 'businesses' && (
        <div className="animate-fade-up space-y-4">
          {message}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] text-slate-500">
              {num(data.businesses.length)} کسب‌وکار — {num(stats.activeBusinesses)} فعال
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" icon="download" onClick={() => exportExcel('businesses')}>
                اکسل
              </Button>
              <Button size="sm" icon="plus" onClick={openNewBiz}>
                کسب‌وکار جدید
              </Button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.businesses.map((b) => {
              const users = businessUsers(b.id)
              const invoices = data.invoices.filter((i) => i.businessId === b.id)
              const revenue = invoices.reduce((s, i) => s + invoiceTotals(i).total, 0)
              return (
                <Card key={b.id} className={cn('p-4', !b.active && 'opacity-70')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ backgroundColor: b.color }}>
                        <Icon name="store" size={19} />
                      </span>
                      <div>
                        <p className="text-[13px] font-bold text-slate-800">{b.name}</p>
                        <p className="text-[10px] text-slate-400">{b.owner}</p>
                      </div>
                    </div>
                    <Badge tone={b.active ? 'green' : 'slate'} dot>
                      {b.active ? 'فعال' : 'غیرفعال'}
                    </Badge>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <p className="text-[9px] text-slate-400">کاربر</p>
                      <p className="text-[12px] font-bold text-slate-800">{num(users.length)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-400">فاکتور</p>
                      <p className="text-[12px] font-bold text-slate-800">{num(invoices.length)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-400">کالا</p>
                      <p className="text-[12px] font-bold text-slate-800">{num(data.products.filter((p) => p.businessId === b.id).length)}</p>
                    </div>
                    <div>
                      <p className="text-[9px] text-slate-400">گردش</p>
                      <p className="text-[12px] font-bold text-slate-800">{shortMoney(revenue)}</p>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400">
                    <span>
                      پلن {PLAN_LABEL[b.plan]} · {money(PLAN_PRICE[b.plan])}
                    </span>
                    <span>پیش‌شماره {b.invoicePrefix}</span>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1" icon="edit" onClick={() => openEditBiz(b)}>
                      ویرایش
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => toggleBusiness(b.id)}>
                      {b.active ? 'تعلیق' : 'فعال‌سازی'}
                    </Button>
                    <button
                      onClick={() => setDeletingBiz(b)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      aria-label="حذف کسب‌وکار"
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {(tab === 'contacts' || tab === 'accounts' || tab === 'categories' || tab === 'products') && resourceTab(tab)}

      {tab === 'moadian' && <MoadianAdmin />}

      {tab === 'logs' && (
        <Card className="animate-fade-up">
          <CardHeader title="گزارش فعالیت پلتفرم" subtitle={`${num(data.logs.length)} رویداد اخیر`} icon="clock" />
          <ul className="divide-y divide-slate-50">
            {data.logs.map((l) => (
              <li key={l.id} className="flex items-start gap-3 px-4 py-3">
                <Avatar name={l.userName} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] leading-5 text-slate-700">
                    <span className="font-semibold">{l.userName}</span> {l.action}
                  </p>
                  <p className="text-[10px] text-slate-400">{relativeLogin(l.at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {tab === 'system' && (
        <div className="animate-fade-up grid gap-4 xl:grid-cols-3">
          {message}
          <div className="space-y-4 xl:col-span-2">
            <Card>
              <CardHeader title="تنظیمات عمومی پلتفرم" subtitle="این مقادیر برای همه کسب‌وکارها اعمال می‌شود." icon="settings" />
              <div className="grid gap-3.5 p-4 sm:grid-cols-2">
                <Field label="نام پلتفرم">
                  <input value={platform.siteName} onChange={(e) => setPlatform({ ...platform, siteName: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
                </Field>
                <Field label="شعار">
                  <input value={platform.tagline} onChange={(e) => setPlatform({ ...platform, tagline: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
                </Field>
                <Field label="تلفن پشتیبانی">
                  <input dir="ltr" value={platform.supportPhone} onChange={(e) => setPlatform({ ...platform, supportPhone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
                </Field>
                <Field label="نرخ مالیات پیش‌فرض (٪)">
                  <input type="number" value={platform.defaultTaxRate} onChange={(e) => setPlatform({ ...platform, defaultTaxRate: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
                </Field>
                <Field label="هدف فروش ماهانه (تومان)">
                  <input type="number" value={platform.salesTarget} onChange={(e) => setPlatform({ ...platform, salesTarget: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
                </Field>
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3.5">
                <p className="text-[11px] text-slate-400">{savedPlatform ? '✓ تنظیمات ذخیره شد' : 'تغییرات را ذخیره کنید تا اعمال شود.'}</p>
                <Button size="sm" icon="check" onClick={savePlatform}>
                  ذخیره تنظیمات
                </Button>
              </div>
            </Card>

            <Card>
              <CardHeader title="پشتیبان‌گیری و خروجی" icon="download" />
              <div className="space-y-2 p-4">
                <Button variant="outline" className="w-full justify-start" icon="download" onClick={() => exportAllExcel()}>
                  دریافت خروجی کامل (Excel — همه بخش‌ها)
                </Button>
                <Button variant="outline" className="w-full justify-start" icon="download" onClick={() => downloadFile('/api/backup/db', 'sinafactor-backup.db')}>
                  دانلود پشتیبان پایگاه‌داده (SQLite)
                </Button>
                <p className="text-[10px] leading-5 text-slate-400">
                  برای پشتیبان‌گیری از پایگاه‌داده، پوشه <span className="font-mono" dir="ltr">data/</span> را کپی کنید. فایل <span className="font-mono" dir="ltr">sinafactor.db</span> شامل همه اطلاعات است.
                </p>
              </div>
            </Card>
          </div>

          <div className="space-y-4">
            <Card>
              <CardHeader title="سلامت داده‌ها" icon="info" />
              <div className="space-y-2.5 p-4 text-[11px]">
                {[
                  ['کاربران', data.users.length],
                  ['کسب‌وکارها', data.businesses.length],
                  ['طرف حساب‌ها', data.contacts.length],
                  ['حساب‌ها', data.accounts.length],
                  ['دسته‌بندی‌ها', data.categories.length],
                  ['کالاها', data.products.length],
                  ['فاکتورها', data.invoices.length],
                  ['چک‌ها', data.checks.length],
                  ['اقساط', data.installments.length],
                  ['رویدادها', data.logs.length],
                ].map(([label, count]) => (
                  <div key={label as string} className="flex items-center justify-between">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-semibold text-slate-700">{num(count as number)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* ------------------------------ user modal ------------------------------ */}
      <Modal
        open={userModal}
        onClose={() => setUserModal(false)}
        title={editingUser ? `مدیریت کاربر: ${editingUser.name}` : 'ساخت کاربر جدید'}
        description="ادمین کل می‌تواند نقش، کسب‌وکار و وضعیت هر کاربر را تعیین کند."
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setUserModal(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submitUser}>
              ذخیره کاربر
            </Button>
          </>
        }
      >
        {message}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="نام و نام خانوادگی" required>
              <input value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
            </Field>
          </div>
          <Field label="شماره موبایل" required>
            <input dir="ltr" value={userForm.mobile} onChange={(e) => setUserForm({ ...userForm, mobile: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="نام کاربری" required>
            <input dir="ltr" value={userForm.username} onChange={(e) => setUserForm({ ...userForm, username: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label={editingUser ? 'رمز عبور جدید' : 'رمز عبور'} hint={editingUser ? 'برای تغییر نکردن، خالی بگذارید.' : 'حداقل ۶ کاراکتر'} required={!editingUser}>
            <input dir="ltr" type="text" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="نقش کاربر">
            <Select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value as Role })}>
              {allRoles.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="کسب‌وکار">
            <Select value={userForm.businessId} disabled={userForm.role === 'superadmin'} onChange={(e) => setUserForm({ ...userForm, businessId: e.target.value })}>
              <option value="">بدون کسب‌وکار (سطح پلتفرم)</option>
              {data.businesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="وضعیت حساب">
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
              <Toggle checked={userForm.active} onChange={(v) => setUserForm({ ...userForm, active: v })} />
              <span className="text-[12px] text-slate-600">{userForm.active ? 'فعال' : 'غیرفعال'}</span>
            </div>
          </Field>
          <div className="sm:col-span-2">
            <Field label="یادداشت داخلی">
              <input value={userForm.note} onChange={(e) => setUserForm({ ...userForm, note: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" placeholder="توضیح برای تیم پشتیبانی" />
            </Field>
          </div>
        </div>
      </Modal>

      {/* ---------------------------- business modal --------------------------- */}
      <Modal
        open={bizModal}
        onClose={() => setBizModal(false)}
        title={editingBiz ? `ویرایش کسب‌وکار: ${editingBiz.name}` : 'ایجاد کسب‌وکار جدید'}
        size="lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setBizModal(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submitBiz}>
              ذخیره
            </Button>
          </>
        }
      >
        {message}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="نام کسب‌وکار" required>
              <input value={bizForm.name} onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
            </Field>
          </div>
          <Field label="مالک">
            <input value={bizForm.owner} onChange={(e) => setBizForm({ ...bizForm, owner: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="پلن">
            <Select value={bizForm.plan} onChange={(e) => setBizForm({ ...bizForm, plan: e.target.value as Plan })}>
              {BUSINESS_PLANS.map((p) => (
                <option key={p} value={p}>
                  {PLAN_LABEL[p]} — {money(PLAN_PRICE[p])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="تلفن">
            <input dir="ltr" value={bizForm.phone} onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="ایمیل">
            <input dir="ltr" value={bizForm.email} onChange={(e) => setBizForm({ ...bizForm, email: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="آدرس">
              <input value={bizForm.address} onChange={(e) => setBizForm({ ...bizForm, address: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
            </Field>
          </div>
          <Field label="کد اقتصادی">
            <input dir="ltr" value={bizForm.economicCode} onChange={(e) => setBizForm({ ...bizForm, economicCode: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="پیش‌شماره فاکتور">
            <input dir="ltr" value={bizForm.invoicePrefix} onChange={(e) => setBizForm({ ...bizForm, invoicePrefix: e.target.value })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-left font-mono text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="نرخ مالیات (٪)">
            <input type="number" value={bizForm.taxRate} onChange={(e) => setBizForm({ ...bizForm, taxRate: Number(e.target.value) })} className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none" />
          </Field>
          <Field label="رنگ برند">
            <div className="flex items-center gap-2">
              {['#4f46e5', '#0f766e', '#b45309', '#be123c', '#0369a1', '#7c3aed'].map((c) => (
                <button
                  key={c}
                  onClick={() => setBizForm({ ...bizForm, color: c })}
                  className={cn('h-8 w-8 rounded-lg ring-2 ring-offset-2', bizForm.color === c ? 'ring-slate-800' : 'ring-transparent')}
                  style={{ backgroundColor: c }}
                  aria-label={`رنگ ${c}`}
                />
              ))}
            </div>
          </Field>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
            <Toggle checked={bizForm.active} onChange={(v) => setBizForm({ ...bizForm, active: v })} />
            <span className="text-[12px] text-slate-600">{bizForm.active ? 'کسب‌وکار فعال' : 'غیرفعال'}</span>
          </div>
        </div>
      </Modal>

      {/* ------------------------------ row modal ------------------------------ */}
      <Modal
        open={rowModal}
        onClose={() => setRowModal(false)}
        title={`${editingRow ? 'ویرایش' : 'افزودن'} ${rowConfig[rowResource].label}`}
        description={`کسب‌وکار: ${businessName(scopeId)}`}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setRowModal(false)}>
              انصراف
            </Button>
            <Button size="sm" icon="check" onClick={submitRow}>
              ذخیره
            </Button>
          </>
        }
      >
        {message}
        <div className="grid gap-3 sm:grid-cols-2">
          {(typeof rowConfig[rowResource].fields === 'function' ? rowConfig[rowResource].fields(scopeId) : rowConfig[rowResource].fields).map((f) => (
            <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
              <Field label={f.label} required={f.required}>
                {f.type === 'select' ? (
                  <Select value={String(rowForm[f.key] ?? '')} onChange={(e) => setRowForm({ ...rowForm, [f.key]: e.target.value })}>
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                ) : f.type === 'toggle' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5">
                    <Toggle checked={Boolean(rowForm[f.key])} onChange={(v) => setRowForm({ ...rowForm, [f.key]: v })} />
                    <span className="text-[12px] text-slate-600">{rowForm[f.key] ? 'فعال' : 'غیرفعال'}</span>
                  </div>
                ) : f.type === 'textarea' ? (
                  <textarea
                    value={String(rowForm[f.key] ?? '')}
                    onChange={(e) => setRowForm({ ...rowForm, [f.key]: e.target.value })}
                    className="min-h-[64px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                ) : (
                  <input
                    type={f.type === 'number' ? 'number' : 'text'}
                    dir={['phone', 'email', 'sku', 'barcode', 'number', 'taxId'].includes(f.key) ? 'ltr' : undefined}
                    value={String(rowForm[f.key] ?? '')}
                    onChange={(e) => setRowForm({ ...rowForm, [f.key]: f.type === 'number' ? Number(e.target.value) : e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-brand-400 focus:outline-none"
                  />
                )}
              </Field>
            </div>
          ))}
        </div>
      </Modal>

      {/* -------------------------------- deletes ------------------------------ */}
      <Modal
        open={!!deletingUser}
        onClose={() => setDeletingUser(null)}
        title="حذف کاربر"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeletingUser(null)}>
              انصراف
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                if (deletingUser) await deleteUser(deletingUser.id)
                setDeletingUser(null)
              }}
            >
              حذف کاربر
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-slate-600">کاربر «{deletingUser?.name}» از همه کسب‌وکارها حذف و دسترسی وی قطع می‌شود.</p>
      </Modal>

      <Modal
        open={!!deletingBiz}
        onClose={() => setDeletingBiz(null)}
        title="حذف کسب‌وکار"
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeletingBiz(null)}>
              انصراف
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={async () => {
                if (deletingBiz) await deleteBusiness(deletingBiz.id)
                setDeletingBiz(null)
              }}
            >
              حذف کامل
            </Button>
          </>
        }
      >
        <p className="text-[13px] leading-6 text-slate-600">
          کسب‌وکار «{deletingBiz?.name}» و تمام کاربران، کالاها، طرف حساب‌ها و اسناد آن حذف می‌شوند. این عمل برگشت‌پذیر نیست.
        </p>
      </Modal>

      <Modal
        open={!!deletingRow}
        onClose={() => setDeletingRow(null)}
        title={`حذف ${deletingRow ? rowConfig[deletingRow.resource as keyof typeof rowConfig]?.label ?? 'مورد' : 'مورد'}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setDeletingRow(null)}>
              انصراف
            </Button>
            <Button variant="danger" size="sm" onClick={confirmDeleteRow}>
              حذف
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-slate-600">«{String(deletingRow?.row.name ?? '')}» حذف می‌شود. این عمل قابل بازگشت نیست.</p>
      </Modal>

      <div className="text-center text-[10px] text-slate-400">
        <PageHeader title="" />
      </div>
    </div>
  )
}
