// Read-only Google Calendar access from the browser via Google Identity Services.
// The access token lives only on this device (localStorage) and expires after about an hour.
import { GOOGLE_CLIENT_ID } from '../../config'

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
const KEY = 'dash.gcal.token'
const API = 'https://www.googleapis.com/calendar/v3'

interface Token {
  access: string
  expires: number
}

export interface CalEvent {
  id: string
  title: string
  start: number // epoch ms (local midnight for all-day events)
  end: number
  allDay: boolean
  color: string
  calendar: string
}

interface TokenResponse {
  access_token?: string
  expires_in?: number
  error?: string
}

interface GoogleOAuth {
  accounts: {
    oauth2: {
      initTokenClient(cfg: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string }) => void }): {
        requestAccessToken(o?: { prompt?: string }): void
      }
      revoke(token: string, done?: () => void): void
    }
  }
}

declare global {
  interface Window {
    google?: GoogleOAuth
  }
}

let gisLoading: Promise<void> | null = null
function loadGis(): Promise<void> {
  if (window.google?.accounts) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Google sign-in'))
    document.head.appendChild(s)
  })
  return gisLoading
}

export const isConfigured = () => GOOGLE_CLIENT_ID.length > 0

export function getToken(): Token | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Token | null
    return t && t.expires > Date.now() + 60e3 ? t : null
  } catch {
    return null
  }
}

const CONNECTED = 'dash.gcal.connected'

/** True once this device has connected a calendar (even if the short-lived token has since expired). */
export const isConnected = () => localStorage.getItem(CONNECTED) === '1'

/** Load Google's sign-in script ahead of time, so a later click can open the popup without being blocked. */
export function preloadGis() {
  if (isConfigured()) loadGis().catch(() => {})
}

function requestToken(): Promise<Token> {
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error ?? 'sign-in failed'))
        const token = { access: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 }
        localStorage.setItem(KEY, JSON.stringify(token))
        localStorage.setItem(CONNECTED, '1')
        resolve(token)
      },
      error_callback: (e) => reject(new Error(e.type)),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

/**
 * Opens Google's popup. Call it straight from a click: browsers block popups that open after an await,
 * which is why the script is preloaded. Remembers consent, so reconnecting is one tap.
 */
export function signIn(): Promise<Token> {
  return window.google?.accounts ? requestToken() : loadGis().then(requestToken)
}

export function signOut() {
  const t = getToken()
  localStorage.removeItem(KEY)
  localStorage.removeItem(CONNECTED)
  Object.keys(localStorage)
    .filter((k) => k.startsWith('dash.cache.gcal'))
    .forEach((k) => localStorage.removeItem(k))
  if (t && window.google) window.google.accounts.oauth2.revoke(t.access)
}

export class AuthExpired extends Error {}

async function api<T>(path: string, token: Token, signal: AbortSignal): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token.access}` }, signal })
  if (res.status === 401) {
    localStorage.removeItem(KEY)
    throw new AuthExpired('expired')
  }
  if (!res.ok) throw new Error(`Google Calendar ${res.status}`)
  return (await res.json()) as T
}

interface ListResp {
  items: { id: string; summary: string; backgroundColor?: string; selected?: boolean; primary?: boolean }[]
}

interface EventsResp {
  items: {
    id: string
    summary?: string
    status?: string
    start: { date?: string; dateTime?: string }
    end: { date?: string; dateTime?: string }
  }[]
}

const localDate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}

/** Events from every calendar shown in the user's Google Calendar, between two times. */
export async function fetchEvents(from: number, to: number, signal: AbortSignal): Promise<CalEvent[]> {
  const token = getToken()
  if (!token) throw new AuthExpired('signed out')
  const list = await api<ListResp>('/users/me/calendarList?minAccessRole=reader', token, signal)
  const cals = list.items.filter((c) => c.selected || c.primary)
  const q = `timeMin=${new Date(from).toISOString()}&timeMax=${new Date(to).toISOString()}&singleEvents=true&orderBy=startTime&maxResults=250`
  const all = await Promise.all(
    cals.map(async (c) => {
      const r = await api<EventsResp>(`/calendars/${encodeURIComponent(c.id)}/events?${q}`, token, signal)
      return r.items
        .filter((e) => e.status !== 'cancelled')
        .map<CalEvent>((e) => {
          const allDay = !!e.start.date
          return {
            id: `${c.id}:${e.id}`,
            title: e.summary ?? '(no title)',
            start: allDay ? localDate(e.start.date!) : Date.parse(e.start.dateTime!),
            end: allDay ? localDate(e.end.date!) : Date.parse(e.end.dateTime!),
            allDay,
            color: c.backgroundColor ?? '#0ea5e9',
            calendar: c.summary,
          }
        })
    }),
  )
  return all.flat().sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay))
}
