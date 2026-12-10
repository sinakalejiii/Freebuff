const TOKEN_KEY = 'sina.token'

declare global {
  interface Window {
    __SINA_API__?: string
    __SINA_HASH__?: boolean
  }
}

export const API_BASE = (typeof window !== 'undefined' && window.__SINA_API__) || ''

export function getToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? ''
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

interface ApiResponse<T> {
  ok: boolean
  status: number
  data?: T
  error?: string
}

const NETWORK_ERROR = 'ارتباط با سرور برقرار نشد. از روشن بودن سرویس مطمئن شوید.'

async function request<T>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
  try {
    const res = await fetch(API_BASE + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    let data: unknown = undefined
    try {
      data = text ? JSON.parse(text) : undefined
    } catch {
      data = undefined
    }
    if (!res.ok) {
      const message = (data as { error?: string } | undefined)?.error ?? `خطای سرور (${res.status})`
      return { ok: false, status: res.status, error: message }
    }
    return { ok: true, status: res.status, data: data as T }
  } catch {
    return { ok: false, status: 0, error: NETWORK_ERROR }
  }
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
}

export function downloadFile(path: string, filename?: string) {
  const params = new URLSearchParams(path.split('?')[1] ?? '')
  params.set('token', getToken())
  const base = path.split('?')[0]
  const url = `${API_BASE}${base}?${params.toString()}`
  const a = document.createElement('a')
  a.href = url
  if (filename) a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

export function exportExcel(resource: string, businessId?: string, filename?: string) {
  const params = new URLSearchParams()
  if (businessId) params.set('businessId', businessId)
  downloadFile(`/api/export/${resource}?${params.toString()}`, filename ?? `sina-factor-${resource}.xlsx`)
}

export function exportAllExcel() {
  downloadFile('/api/export-all', 'sina-factor-all.xlsx')
}
