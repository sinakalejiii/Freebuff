import type { Role } from './types'

/** Routes each role may open. `*` means unrestricted. */
export const ROLE_PAGES: Record<Role, string[]> = {
  superadmin: ['*'],
  admin: [
    '/',
    '/invoices',
    '/products',
    '/categories',
    '/contacts',
    '/accounts',
    '/payments',
    '/checks',
    '/installments',
    '/reports',
    '/moadian',
    '/users',
    '/settings',
  ],
  accountant: [
    '/',
    '/invoices',
    '/products',
    '/categories',
    '/contacts',
    '/accounts',
    '/payments',
    '/checks',
    '/installments',
    '/reports',
    '/moadian',
  ],
  seller: ['/', '/invoices', '/products', '/contacts', '/moadian'],
  viewer: ['/', '/invoices', '/contacts', '/reports'],
}

export function canAccess(role: Role | undefined, path: string): boolean {
  if (!role) return false
  const allowed = ROLE_PAGES[role]
  if (allowed.includes('*')) return true
  if (path === '/') return allowed.includes('/')
  return allowed.some((p) => p !== '/' && path.startsWith(p))
}
