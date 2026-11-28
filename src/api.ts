import { Capacitor } from '@capacitor/core'
import type {
  DraftInvite,
  InboxMessage,
  MatchItem,
  PlanResponse,
  ProjectSummary,
  UserProfile,
} from './types'

const rawEnvUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '')
const envUrl = rawEnvUrl && !/^https?:\/\//i.test(rawEnvUrl) ? `https://${rawEnvUrl}` : rawEnvUrl
const isLocalBrowser = !Capacitor.isNativePlatform() && typeof window !== 'undefined' && window.location.hostname === 'localhost'
const BASE = isLocalBrowser && !envUrl.startsWith('https://') ? 'http://localhost:5000' : (envUrl || 'http://localhost:5000')

const store = {
  get: (k: string): string | null => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k: string, v: string): void => {
    try {
      localStorage.setItem(k, v)
    } catch {
      // ignore storage errors
    }
  },
  del: (k: string): void => {
    try {
      localStorage.removeItem(k)
    } catch {
      // ignore storage errors
    }
  },
}

export const getToken = (): string | null => store.get('token')
export const setToken = (t: string | null): void => (t ? store.set('token', t) : store.del('token'))

interface RequestError extends Error {
  status?: number
}

async function request<T>(path: string, { method = 'GET', body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  const cacheKey = `cache:${path}`
  try {
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = (await res.json().catch(() => ({}))) as { error?: string } & T
    if (!res.ok) {
      if (res.status === 401 && !path.startsWith('/api/auth/')) {
        setToken(null)
        window.dispatchEvent(new CustomEvent('auth-expired'))
      }
      const err: RequestError = new Error(data.error || res.statusText)
      err.status = res.status
      throw err
    }
    if (method === 'GET') store.set(cacheKey, JSON.stringify(data))
    return data
  } catch (e) {
    const reqErr = e as RequestError
    if (method === 'GET' && !reqErr.status) {
      const cached = store.get(cacheKey)
      if (cached) {
        window.dispatchEvent(new CustomEvent('offline-data'))
        return JSON.parse(cached) as T
      }
    }
    throw e
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', { method: 'POST', body: { email, password } }),
  register: (b: { name: string; email: string; password: string; skills: string[]; college?: string }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', { method: 'POST', body: b }),
  me: () => request<UserProfile>('/api/me'),
  updateMe: (b: { name: string; bio: string; availability: string; college?: string; skills: string[] }) =>
    request<UserProfile>('/api/me', { method: 'PUT', body: b }),
  pushToken: (token: string) => request<{ ok: boolean }>('/api/me/push-token', { method: 'POST', body: { token } }),
  projects: (q = '', skills: string[] | string = []) => {
    const skillParam = Array.isArray(skills) ? skills.join(',') : skills
    return request<ProjectSummary[]>(`/api/projects?q=${encodeURIComponent(q)}&skill=${encodeURIComponent(skillParam)}`)
  },
  project: (id: string) => request<ProjectSummary>(`/api/projects/${id}`),
  matches: (id: string) => request<MatchItem[]>(`/api/projects/${id}/matches`),
  createProject: (b: { title: string; description: string; needed_skills: string[] }) =>
    request<ProjectSummary>('/api/projects', { method: 'POST', body: b }),
  join: (code: string) => request<ProjectSummary>('/api/projects/join', { method: 'POST', body: { code } }),
  plan: (goal: string, minPct = 0) =>
    request<PlanResponse>('/api/agent/plan', { method: 'POST', body: { goal, min_pct: minPct } }),
  approve: (drafts: DraftInvite[], actionId?: string) =>
    request<{ sent: number }>('/api/agent/approve', { method: 'POST', body: { drafts, action_id: actionId } }),
  messages: () => request<InboxMessage[]>('/api/messages'),
}
