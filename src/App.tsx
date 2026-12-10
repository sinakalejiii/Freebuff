import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import Layout from './components/Layout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Invoices from './pages/Invoices'
import InvoiceEditor from './pages/InvoiceEditor'
import InvoicePrint from './pages/InvoicePrint'
import Products from './pages/Products'
import Categories from './pages/Categories'
import Contacts from './pages/Contacts'
import Accounts from './pages/Accounts'
import Payments from './pages/Payments'
import Checks from './pages/Checks'
import Installments from './pages/Installments'
import Reports from './pages/Reports'
import Moadian from './pages/Moadian'
import Users from './pages/Users'
import Settings from './pages/Settings'
import Admin from './pages/Admin'
import { useStore } from './lib/store'
import { canAccess } from './lib/roles'
import { Button, EmptyState } from './components/ui'

function Splash({ text = 'در حال بارگذاری سامانه…' }: { text?: string }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[#f6f7fb]">
      <div className="flex flex-col items-center gap-3">
        <span className="h-10 w-10 animate-spin rounded-full border-[3px] border-brand-200 border-t-brand-600" />
        <p className="text-[12px] text-slate-500">{text}</p>
      </div>
    </div>
  )
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useStore()
  const location = useLocation()
  if (!ready) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

function Guard({ path, children }: { path: string; children: ReactNode }) {
  const { user, isSuperAdmin } = useStore()
  if (isSuperAdmin || canAccess(user?.role, path)) return <>{children}</>
  return (
    <div className="rounded-2xl border border-slate-200 bg-white">
      <EmptyState
        icon="lock"
        title="دسترسی به این بخش برای شما مجاز نیست"
        description="برای دریافت دسترسی با مدیر کسب‌وکار یا ادمین کل تماس بگیرید."
        action={
          <Button variant="outline" size="sm" onClick={() => history.back()}>
            بازگشت
          </Button>
        }
      />
    </div>
  )
}

function LoginRoute() {
  const { user, ready } = useStore()
  if (!ready) return <Splash />
  if (user) return <Navigate to="/" replace />
  return <Login />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginRoute />} />
      <Route
        path="/invoices/:id/print"
        element={
          <RequireAuth>
            <InvoicePrint />
          </RequireAuth>
        }
      />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route
          path="invoices"
          element={
            <Guard path="/invoices">
              <Invoices />
            </Guard>
          }
        />
        <Route
          path="invoices/new"
          element={
            <Guard path="/invoices">
              <InvoiceEditor />
            </Guard>
          }
        />
        <Route
          path="invoices/:id/edit"
          element={
            <Guard path="/invoices">
              <InvoiceEditor />
            </Guard>
          }
        />
        <Route
          path="products"
          element={
            <Guard path="/products">
              <Products />
            </Guard>
          }
        />
        <Route
          path="categories"
          element={
            <Guard path="/categories">
              <Categories />
            </Guard>
          }
        />
        <Route
          path="contacts"
          element={
            <Guard path="/contacts">
              <Contacts />
            </Guard>
          }
        />
        <Route
          path="accounts"
          element={
            <Guard path="/accounts">
              <Accounts />
            </Guard>
          }
        />
        <Route
          path="payments"
          element={
            <Guard path="/payments">
              <Payments />
            </Guard>
          }
        />
        <Route
          path="checks"
          element={
            <Guard path="/checks">
              <Checks />
            </Guard>
          }
        />
        <Route
          path="installments"
          element={
            <Guard path="/installments">
              <Installments />
            </Guard>
          }
        />
        <Route
          path="reports"
          element={
            <Guard path="/reports">
              <Reports />
            </Guard>
          }
        />
        <Route
          path="moadian"
          element={
            <Guard path="/moadian">
              <Moadian />
            </Guard>
          }
        />
        <Route
          path="users"
          element={
            <Guard path="/users">
              <Users />
            </Guard>
          }
        />
        <Route
          path="settings"
          element={
            <Guard path="/settings">
              <Settings />
            </Guard>
          }
        />
        <Route
          path="admin"
          element={
            <Guard path="/admin">
              <Admin />
            </Guard>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
