export type Role = 'superadmin' | 'admin' | 'accountant' | 'seller' | 'viewer'

export interface User {
  id: string
  name: string
  mobile: string
  username: string
  role: Role
  businessId: string | null
  active: boolean | number
  createdAt: string
  lastLogin: string | null
  note?: string
}

export type Plan = 'trial' | 'basic' | 'pro' | 'enterprise'

export interface Business {
  id: string
  name: string
  owner: string
  phone: string
  email: string
  address: string
  economicCode: string
  plan: Plan
  active: boolean | number
  color: string
  invoicePrefix: string
  taxRate: number
  createdAt: string
}

export type AccountType = 'bank' | 'cash' | 'pos' | 'other'

export interface Account {
  id: string
  businessId: string
  name: string
  type: AccountType
  bank: string
  number: string
  balance: number
  active: boolean | number
  note: string
  createdAt: string
}

export type ContactRole = 'customer' | 'supplier' | 'both'

export interface Contact {
  id: string
  businessId: string
  name: string
  kind: 'person' | 'company'
  role: ContactRole
  phone: string
  email: string
  address: string
  taxId: string
  note: string
  createdAt: string
}

export interface Category {
  id: string
  businessId: string
  name: string
  parentId: string | null
  createdAt: string
}

export interface Product {
  id: string
  businessId: string
  categoryId: string | null
  name: string
  sku: string
  barcode: string
  unit: string
  price: number
  cost: number
  stock: number
  minStock: number
  active: boolean | number
  createdAt: string
}

export interface InvoiceItem {
  id?: string
  productId: string | null
  name: string
  qty: number
  price: number
  discount: number
}

export type InvoiceType = 'sale' | 'proforma' | 'purchase'
export type InvoiceStatus = 'draft' | 'unpaid' | 'partial' | 'paid' | 'canceled'
export type PrintSize = 'A4' | 'A5'
export type PrintOrientation = 'portrait' | 'landscape'

export interface Invoice {
  id: string
  businessId: string
  number: string
  type: InvoiceType
  contactId: string
  date: string
  dueDate: string
  items: InvoiceItem[]
  discount: number
  taxRate: number
  status: InvoiceStatus
  note: string
  printSize: PrintSize
  printOrientation: PrintOrientation
  createdBy: string
  createdAt: string
}

export interface Payment {
  id: string
  businessId: string
  type: 'receive' | 'pay'
  contactId: string | null
  accountId: string | null
  amount: number
  date: string
  method: 'cash' | 'transfer' | 'card' | 'check'
  invoiceId?: string | null
  note: string
}

export interface Check {
  id: string
  businessId: string
  type: 'received' | 'paid'
  contactId: string | null
  accountId: string | null
  partyName?: string
  bank: string
  number: string
  amount: number
  dueDate: string
  status: 'pending' | 'passed' | 'bounced' | 'returned'
  note: string
}

export interface Installment {
  id: string
  businessId: string
  contactId: string
  title: string
  total: number
  count: number
  paidCount: number
  startDate: string
  status: 'active' | 'done' | 'late'
}

export type TaxStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'failed' | 'canceled' | 'corrected'
export type TaxKind = 'normal' | 'corrective' | 'cancel' | 'return'
export type TaxInvoiceType = 'type1' | 'type2' | 'type3'

export interface TaxInvoice {
  id: string
  businessId: string
  invoiceId: string | null
  kind: TaxKind
  invoiceType: TaxInvoiceType
  pattern: string
  status: TaxStatus
  taxId: string
  referenceId: string
  uid: string
  referenceTaxId: string
  invoiceNumber: string
  buyerName: string
  buyerEconomicCode: string
  amount: number
  taxAmount: number
  payload: string
  response: string
  error: string
  sentAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string | null
}

export interface MoadianApiSettings {
  enabled: boolean
  defaultMode: 'sandbox' | 'production'
  sandboxUrl: string
  productionUrl: string
  apiPrefix: string
  timeoutMs: number
}

export interface MoadianSettings {
  businessId: string
  memoryId: string
  economicCode: string
  clientId: string
  mode: 'sandbox' | 'production'
  endpoint: string
  autoSend: boolean
  updatedAt: string
  hasPrivateKey: boolean
  hasCertificate: boolean
  privateKeyMasked: string
  ready: boolean
  scope?: 'user' | 'business' | 'none'
  inherited?: boolean
  api?: MoadianApiSettings
  defaults?: { sandbox: string; production: string }
}

export const TAX_STATUS_LABEL: Record<TaxStatus, string> = {
  draft: 'پیش‌نویس',
  sent: 'ارسال‌شده',
  accepted: 'تأییدشده',
  rejected: 'ردشده',
  failed: 'خطای ارسال',
  canceled: 'باطل‌شده',
  corrected: 'اصلاح‌شده',
}

export const TAX_KIND_LABEL: Record<TaxKind, string> = {
  normal: 'صورتحساب عادی',
  corrective: 'صورتحساب اصلاحی',
  cancel: 'صورتحساب ابطالی',
  return: 'برگشت از فروش',
}

export const TAX_INVOICE_TYPE_LABEL: Record<TaxInvoiceType, string> = {
  type1: 'نوع اول — فاکتور رسمی',
  type2: 'نوع دوم — بدون اطلاعات الزامی خریدار',
  type3: 'نوع سوم — رسید کارتخوان / درگاه پرداخت',
}

export interface LogEntry {
  id: string
  at: string
  userId: string
  userName: string
  action: string
}

export interface Settings {
  siteName: string
  tagline: string
  supportPhone: string
  defaultTaxRate: number
  invoicePrefix: string
  currency: string
  allowSignup: boolean
  maintenance: boolean
  salesTarget: number
}

export const ROLE_LABEL: Record<Role, string> = {
  superadmin: 'ادمین کل',
  admin: 'مدیر کسب‌وکار',
  accountant: 'حسابدار',
  seller: 'فروشنده',
  viewer: 'مشاهده‌گر',
}

export const PLAN_LABEL: Record<Plan, string> = {
  trial: 'آزمایشی',
  basic: 'پایه',
  pro: 'حرفه‌ای',
  enterprise: 'سازمانی',
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  bank: 'حساب بانکی',
  cash: 'صندوق نقدی',
  pos: 'دستگاه کارتخوان',
  other: 'سایر',
}

export const CONTACT_ROLE_LABEL: Record<ContactRole, string> = {
  customer: 'مشتری',
  supplier: 'تأمین‌کننده',
  both: 'مشتری و تأمین‌کننده',
}

export const INVOICE_TYPE_LABEL: Record<InvoiceType, string> = {
  sale: 'فاکتور فروش',
  proforma: 'پیش‌فاکتور',
  purchase: 'فاکتور خرید',
}

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'پیش‌نویس',
  unpaid: 'پرداخت‌نشده',
  partial: 'پرداخت جزئی',
  paid: 'پرداخت‌شده',
  canceled: 'لغو شده',
}

export const CHECK_STATUS_LABEL: Record<Check['status'], string> = {
  pending: 'در جریان',
  passed: 'وصول شده',
  bounced: 'برگشتی',
  returned: 'عودت داده شده',
}

export const METHOD_LABEL: Record<Payment['method'], string> = {
  cash: 'نقدی',
  transfer: 'کارت به کارت',
  card: 'دستگاه کارتخوان',
  check: 'چک',
}
