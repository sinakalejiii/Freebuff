import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useBusiness, useStore } from '../lib/store'
import { ROLE_LABEL, type Role } from '../lib/types'
import { Icon, type IconName } from './icons'
import { Avatar, cn } from './ui'
import { jalaliShort, num, relativeLogin } from '../lib/format'
import { canAccess } from '../lib/roles'

interface NavItem {
  to: string
  label: string
  icon: IconName
  roles?: Role[]
}

const navGroups: { title: string; items: NavItem[] }[] = [
  {
    title: 'عملیات روزانه',
    items: [
      { to: '/', label: 'داشبورد', icon: 'dashboard' },
      { to: '/invoices', label: 'فاکتور و اسناد', icon: 'invoice' },
      { to: '/products', label: 'کالا و انبار', icon: 'box' },
      { to: '/categories', label: 'دسته‌بندی کالاها', icon: 'filter', roles: ['admin', 'accountant'] },
      { to: '/contacts', label: 'طرف حساب‌ها', icon: 'users' },
    ],
  },
  {
    title: 'مالی',
    items: [
      { to: '/accounts', label: 'حساب‌ها', icon: 'card', roles: ['admin', 'accountant'] },
      { to: '/payments', label: 'دریافت و پرداخت', icon: 'wallet', roles: ['admin', 'accountant'] },
      { to: '/checks', label: 'مدیریت چک', icon: 'cheque', roles: ['admin', 'accountant'] },
      { to: '/installments', label: 'اقساط و مطالبات', icon: 'calendar', roles: ['admin', 'accountant'] },
      { to: '/reports', label: 'گزارش‌ها', icon: 'chart' },
      { to: '/moadian', label: 'سامانه مودیان', icon: 'shield', roles: ['admin', 'accountant', 'seller'] },
    ],
  },
  {
    title: 'مدیریت',
    items: [
      { to: '/users', label: 'کاربران', icon: 'shield', roles: ['admin'] },
      { to: '/settings', label: 'تنظیمات', icon: 'settings', roles: ['admin'] },
    ],
  },
  {
    title: 'پلتفرم',
    items: [{ to: '/admin', label: 'پنل ادمین کل', icon: 'lock', roles: ['superadmin'] }],
  },
]

const titles: Record<string, string> = {
  '/': 'داشبورد مدیریتی',
  '/invoices': 'فاکتور و اسناد فروش',
  '/products': 'کالا و انبار',
  '/categories': 'دسته‌بندی کالاها',
  '/contacts': 'طرف حساب‌ها',
  '/accounts': 'حساب‌های مالی',
  '/payments': 'دریافت و پرداخت',
  '/checks': 'مدیریت چک',
  '/installments': 'اقساط و مطالبات',
  '/reports': 'گزارش‌ها و تحلیل',
  '/moadian': 'سامانه مودیان',
  '/users': 'مدیریت کاربران',
  '/settings': 'تنظیمات',
  '/admin': 'پنل ادمین کل',
}

function Logo() {
  const { settings } = useStore()
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/25">
        <Icon name="invoice" size={21} />
      </span>
      <span className="leading-tight">
        <span className="block text-[15px] font-extrabold text-slate-900">{settings.siteName}</span>
        <span className="block text-[10px] font-medium text-slate-400">مدیریت فروش و انبار</span>
      </span>
    </div>
  )
}

export default function Layout() {
  const { data, user, settings, logout, isSuperAdmin, activeBusinessId, setActiveBusinessId } = useStore()
  const { business } = useBusiness()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawer, setDrawer] = useState(false)
  const [menu, setMenu] = useState<'user' | 'bell' | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDrawer(false)
    setMenu(null)
  }, [location.pathname])

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(null)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const alerts = useMemo(() => {
    const low = data.products.filter((p) => p.businessId === business?.id && p.stock <= p.minStock)
    const pending = data.checks.filter((c) => c.businessId === business?.id && c.status === 'pending')
    const unpaid = data.invoices.filter((i) => i.businessId === business?.id && (i.status === 'unpaid' || i.status === 'partial'))
    const items: { title: string; meta: string; tone: 'amber' | 'rose' | 'brand' }[] = []
    if (low.length) items.push({ title: `${num(low.length)} کالا به نقطه سفارش رسیده`, meta: 'کالا و انبار', tone: 'amber' })
    if (pending.length) items.push({ title: `${num(pending.length)} چک در انتظار سررسید`, meta: 'مدیریت چک', tone: 'brand' })
    if (unpaid.length) items.push({ title: `${num(unpaid.length)} فاکتور پرداخت‌نشده`, meta: 'فاکتور و اسناد', tone: 'rose' })
    return items
  }, [data, business])

  const title = titles[location.pathname] ?? (location.pathname.startsWith('/invoices') ? 'فاکتور و اسناد فروش' : settings.siteName)

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo />
        <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden" aria-label="بستن منو">
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="mx-3 mb-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5">
        {isSuperAdmin ? (
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white" style={{ backgroundColor: business?.color ?? '#4f46e5' }}>
              <Icon name="store" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="mb-0.5 text-[10px] text-slate-400">کسب‌وکار فعال</p>
              <select
                value={activeBusinessId || business?.id || ''}
                onChange={(e) => setActiveBusinessId(e.target.value)}
                className="w-full cursor-pointer truncate bg-transparent text-[12px] font-semibold text-slate-800 focus:outline-none"
              >
                {data.businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg text-white" style={{ backgroundColor: business?.color ?? '#4f46e5' }}>
              <Icon name="store" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] font-semibold text-slate-800">{business?.name ?? '—'}</p>
              <p className="text-[10px] text-slate-400">{business?.plan === 'pro' ? 'پلن حرفه‌ای' : 'پلن فعال'}</p>
            </div>
          </div>
        )}
      </div>

      <nav className="no-scrollbar flex-1 space-y-3.5 overflow-y-auto px-3 pb-4">
        {navGroups.map((group) => {
          const items = group.items.filter((i) => {
            if (i.roles && !(user && i.roles.includes(user.role)) && !isSuperAdmin) return false
            return isSuperAdmin ? true : canAccess(user?.role, i.to)
          })
          if (!items.length) return null
          return (
            <div key={group.title}>
              <p className="mb-1.5 px-2 text-[10px] font-bold tracking-wide text-slate-400">{group.title}</p>
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      className={({ isActive }) =>
                        cn(
                          'group flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-[13px] font-medium transition',
                          isActive
                            ? 'bg-brand-50 text-brand-700 shadow-[inset_3px_0_0_0_#4f46e5]'
                            : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon name={item.icon} size={18} className={cn(isActive ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600')} />
                          <span className="flex-1 truncate">{item.label}</span>
                          {item.to === '/admin' && <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[9px] font-bold text-rose-600">ویژه</span>}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-2.5">
          <Avatar name={user?.name ?? '—'} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-slate-800">{user?.name}</p>
            <p className="text-[10px] text-slate-400">{user ? ROLE_LABEL[user.role] : ''}</p>
          </div>
          <button onClick={logout} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" title="خروج" aria-label="خروج">
            <Icon name="logout" size={17} />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#f6f7fb]">
      <aside className="fixed inset-y-0 right-0 z-30 hidden w-64 border-l border-slate-200/80 bg-white lg:block">{sidebar}</aside>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 right-0 w-[280px] max-w-[85vw] bg-white shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="lg:mr-64">
        <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-2 px-4 sm:px-6">
            <button onClick={() => setDrawer(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="باز کردن منو">
              <Icon name="menu" size={20} />
            </button>
            <div className="hidden min-w-0 sm:block">
              <p className="truncate text-[13px] font-semibold text-slate-800">{title}</p>
              <p className="text-[10px] text-slate-400">
                {jalaliShort(new Date().toISOString())} — {user?.name} ({user ? ROLE_LABEL[user.role] : ''})
              </p>
            </div>

            <div className="flex-1" />

            <button
              onClick={() => navigate('/invoices/new')}
              className="hidden items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-2 text-[12px] font-semibold text-white shadow-sm shadow-brand-600/25 transition hover:bg-brand-700 sm:inline-flex"
            >
              <Icon name="plus" size={16} /> فاکتور جدید
            </button>

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenu(menu === 'bell' ? null : 'bell')}
                className="relative rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                aria-label="اعلان‌ها"
              >
                <Icon name="bell" size={19} />
                {alerts.length > 0 && <span className="absolute top-1.5 left-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}
              </button>

              {menu === 'bell' && (
                <div className="animate-fade-up absolute left-0 mt-2 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="border-b border-slate-100 px-4 py-2.5 text-[12px] font-bold text-slate-700">اعلان‌ها</div>
                  <ul className="divide-y divide-slate-50">
                    {alerts.length === 0 && <li className="px-4 py-5 text-center text-xs text-slate-400">اعلان جدیدی نیست</li>}
                    {alerts.map((a) => (
                      <li key={a.title} className="flex items-start gap-2.5 px-4 py-3">
                        <span className={cn('mt-0.5 grid h-7 w-7 place-items-center rounded-lg', a.tone === 'rose' ? 'bg-rose-50 text-rose-600' : a.tone === 'amber' ? 'bg-amber-50 text-amber-600' : 'bg-brand-50 text-brand-600')}>
                          <Icon name="alert" size={14} />
                        </span>
                        <div>
                          <p className="text-[12px] font-medium text-slate-700">{a.title}</p>
                          <p className="text-[10px] text-slate-400">{a.meta}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="relative">
              <button onClick={() => setMenu(menu === 'user' ? null : 'user')} className="flex items-center gap-2 rounded-xl p-1 transition hover:bg-slate-100">
                <Avatar name={user?.name ?? '—'} size="sm" />
                <span className="hidden text-right sm:block">
                  <span className="block text-[12px] font-semibold text-slate-800">{user?.name}</span>
                  <span className="block text-[10px] text-slate-400">{user ? ROLE_LABEL[user.role] : ''}</span>
                </span>
                <Icon name="chevron-down" size={14} className="hidden text-slate-400 sm:block" />
              </button>

              {menu === 'user' && (
                <div className="animate-fade-up absolute left-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
                  <div className="flex items-center gap-2.5 border-b border-slate-100 px-4 py-3">
                    <Avatar name={user?.name ?? '—'} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-slate-800">{user?.name}</p>
                      <p className="truncate text-[10px] text-slate-400" dir="ltr">
                        {user?.mobile}
                      </p>
                    </div>
                  </div>
                  <div className="p-1.5">
                    <p className="px-2.5 py-1.5 text-[10px] text-slate-400">آخرین ورود: {relativeLogin(user?.lastLogin ?? null)}</p>
                    {isSuperAdmin && (
                      <button onClick={() => navigate('/admin')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-slate-600 hover:bg-slate-100">
                        <Icon name="lock" size={15} /> پنل ادمین کل
                      </button>
                    )}
                    <button onClick={() => navigate('/settings')} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-slate-600 hover:bg-slate-100">
                      <Icon name="settings" size={15} /> تنظیمات
                    </button>
                    <button onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-rose-600 hover:bg-rose-50">
                      <Icon name="logout" size={15} /> خروج از حساب
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6">
          <Outlet />
        </main>

        <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 pb-6 text-[10px] text-slate-400 sm:px-6">
          <span>
            © {jalaliShort(new Date().toISOString()).slice(0, 4)} {settings.siteName} — تمام حقوق محفوظ است.
          </span>
          <span className="flex items-center gap-3">
            <span>پشتیبانی: {settings.supportPhone || '—'}</span>
            <span className="hidden sm:inline">نسخه ۲.۰ — داده‌ها روی سرور شما ذخیره می‌شوند</span>
          </span>
        </footer>
      </div>
    </div>
  )
}
