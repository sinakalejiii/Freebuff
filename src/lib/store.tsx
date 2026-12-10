import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createContext, useContext } from 'react'
import { api, clearToken, getToken, setToken } from './api'
import type { Account, Business, Category, Check, Contact, Invoice, Installment, LogEntry, Payment, Product, Role, Settings, TaxInvoice, User } from './types'

export interface Data {
  users: User[]
  businesses: Business[]
  accounts: Account[]
  contacts: Contact[]
  categories: Category[]
  products: Product[]
  invoices: Invoice[]
  payments: Payment[]
  checks: Check[]
  installments: Installment[]
  taxInvoices: TaxInvoice[]
  logs: LogEntry[]
}

const empty: Data = {
  users: [],
  businesses: [],
  accounts: [],
  contacts: [],
  categories: [],
  products: [],
  invoices: [],
  payments: [],
  checks: [],
  installments: [],
  taxInvoices: [],
  logs: [],
}

interface Store {
  ready: boolean
  loading: boolean
  error: string
  data: Data
  user: User | null
  settings: Settings
  isSuperAdmin: boolean
  activeBusinessId: string
  setActiveBusinessId: (id: string) => void
  login: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => void
  refresh: () => Promise<void>
  save: (resource: string, payload: Record<string, unknown>, id?: string | null) => Promise<{ ok: boolean; error?: string }>
  remove: (resource: string, id: string) => Promise<{ ok: boolean; error?: string }>
  saveInvoice: (payload: Record<string, unknown>, id?: string | null) => Promise<{ ok: boolean; error?: string }>
  deleteInvoice: (id: string) => Promise<{ ok: boolean; error?: string }>
  saveUser: (payload: Record<string, unknown>, id?: string | null) => Promise<{ ok: boolean; error?: string }>
  deleteUser: (id: string) => Promise<{ ok: boolean; error?: string }>
  toggleUser: (id: string) => Promise<void>
  saveBusiness: (payload: Record<string, unknown>, id?: string | null) => Promise<{ ok: boolean; error?: string }>
  toggleBusiness: (id: string) => Promise<void>
  deleteBusiness: (id: string) => Promise<{ ok: boolean; error?: string }>
  updateSettings: (payload: Partial<Settings>) => Promise<{ ok: boolean; error?: string }>
}

const StoreContext = createContext<Store | null>(null)

const defaultSettings: Settings = {
  siteName: 'سینا فاکتور',
  tagline: 'فروش، انبار و حسابداری یکپارچه',
  supportPhone: '',
  defaultTaxRate: 9,
  invoicePrefix: 'INV',
  currency: 'تومان',
  allowSignup: true,
  maintenance: false,
  salesTarget: 1_200_000_000,
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(empty)
  const [user, setUser] = useState<User | null>(null)
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeBusinessId, setActiveBusinessIdState] = useState(() => localStorage.getItem('sina.business') || '')

  const load = useCallback(async () => {
    setLoading(true)
    const res = await api.get<{
      user: User
      businesses: Business[]
      users: User[]
      accounts: Account[]
      contacts: Contact[]
      categories: Category[]
      products: Product[]
      invoices: Invoice[]
      payments: Payment[]
      checks: Check[]
      installments: Installment[]
      taxInvoices: TaxInvoice[]
      logs: LogEntry[]
      settings: Settings
    }>('/api/bootstrap')

    if (res.ok && res.data) {
      setUser(res.data.user)
      setSettings({ ...defaultSettings, ...res.data.settings })
      setData({
        users: res.data.users,
        businesses: res.data.businesses,
        accounts: res.data.accounts,
        contacts: res.data.contacts,
        categories: res.data.categories,
        products: res.data.products,
        invoices: res.data.invoices,
        payments: res.data.payments,
        checks: res.data.checks,
        installments: res.data.installments,
        taxInvoices: res.data.taxInvoices ?? [],
        logs: res.data.logs,
      })
      const stored = localStorage.getItem('sina.business')
      const valid = res.data.businesses.some((b) => b.id === stored)
      if (!valid) {
        const next = res.data.user.businessId ?? res.data.businesses[0]?.id ?? ''
        setActiveBusinessIdState(next)
        localStorage.setItem('sina.business', next)
      }
      setError('')
    } else if (res.status === 401 || res.status === 403) {
      clearToken()
      setUser(null)
    } else {
      setError(res.error ?? 'خطا در دریافت داده‌ها')
    }
    setLoading(false)
    setReady(true)
  }, [])

  useEffect(() => {
    if (getToken()) load()
    else setReady(true)
  }, [load])

  const login = useCallback(
    async (identifier: string, password: string) => {
      const res = await api.post<{ token: string; user: User; business: Business | null }>('/api/auth/login', { identifier, password })
      if (!res.ok || !res.data) return { ok: false, error: res.error ?? 'ورود ناموفق بود.' }
      setToken(res.data.token)
      localStorage.setItem('sina.business', res.data.user.businessId ?? '')
      await load()
      return { ok: true }
    },
    [load],
  )

  const logout = useCallback(() => {
    clearToken()
    setUser(null)
    setData(empty)
  }, [])

  const save = useCallback(
    async (resource: string, payload: Record<string, unknown>, id?: string | null) => {
      const res = id ? await api.put(`/api/${resource}/${id}`, payload) : await api.post(`/api/${resource}`, payload)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const remove = useCallback(
    async (resource: string, id: string) => {
      const res = await api.del(`/api/${resource}/${id}`)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const saveInvoice = useCallback(
    async (payload: Record<string, unknown>, id?: string | null) => {
      const res = id ? await api.put(`/api/invoices/${id}`, payload) : await api.post('/api/invoices', payload)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const deleteInvoice = useCallback(
    async (id: string) => {
      const res = await api.del(`/api/invoices/${id}`)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const saveUser = useCallback(
    async (payload: Record<string, unknown>, id?: string | null) => {
      const res = id ? await api.put(`/api/users/${id}`, payload) : await api.post('/api/users', payload)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const deleteUser = useCallback(
    async (id: string) => {
      const res = await api.del(`/api/users/${id}`)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const toggleUser = useCallback(
    async (id: string) => {
      await api.patch(`/api/users/${id}/active`, {})
      await load()
    },
    [load],
  )

  const saveBusiness = useCallback(
    async (payload: Record<string, unknown>, id?: string | null) => {
      const res = id ? await api.put(`/api/businesses/${id}`, payload) : await api.post('/api/businesses', payload)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const toggleBusiness = useCallback(
    async (id: string) => {
      await api.patch(`/api/businesses/${id}/active`, {})
      await load()
    },
    [load],
  )

  const deleteBusiness = useCallback(
    async (id: string) => {
      const res = await api.del(`/api/businesses/${id}`)
      if (!res.ok) return { ok: false, error: res.error }
      await load()
      return { ok: true }
    },
    [load],
  )

  const updateSettings = useCallback(
    async (payload: Partial<Settings>) => {
      const res = await api.put<Settings>('/api/settings', payload)
      if (!res.ok) return { ok: false, error: res.error }
      if (res.data) setSettings({ ...defaultSettings, ...res.data })
      await load()
      return { ok: true }
    },
    [load],
  )

  const setActiveBusinessId = useCallback((id: string) => {
    localStorage.setItem('sina.business', id)
    setActiveBusinessIdState(id)
  }, [])

  const value: Store = useMemo(
    () => ({
      ready,
      loading,
      error,
      data,
      user,
      settings,
      isSuperAdmin: user?.role === 'superadmin',
      activeBusinessId,
      setActiveBusinessId,
      login,
      logout,
      refresh: load,
      save,
      remove,
      saveInvoice,
      deleteInvoice,
      saveUser,
      deleteUser,
      toggleUser,
      saveBusiness,
      toggleBusiness,
      deleteBusiness,
      updateSettings,
    }),
    [
      ready,
      loading,
      error,
      data,
      user,
      settings,
      activeBusinessId,
      setActiveBusinessId,
      login,
      logout,
      load,
      save,
      remove,
      saveInvoice,
      deleteInvoice,
      saveUser,
      deleteUser,
      toggleUser,
      saveBusiness,
      toggleBusiness,
      deleteBusiness,
      updateSettings,
    ],
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export function useBusiness() {
  const { data, user, isSuperAdmin, activeBusinessId } = useStore()
  const businessId = user?.businessId ?? (isSuperAdmin ? activeBusinessId || data.businesses[0]?.id : data.businesses[0]?.id) ?? ''
  const business = data.businesses.find((b) => b.id === businessId) ?? data.businesses[0]
  return { business, businessId, isSuperAdmin }
}

export function canManageRole(role: Role | undefined) {
  return role === 'admin' || role === 'superadmin'
}
