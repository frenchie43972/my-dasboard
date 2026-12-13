import { useCallback, useEffect, useRef, useState } from 'react'
import { WORKER_URL } from '../../config'
import { useRefresh } from '../../lib/refresh'
import { request, sortItems, withPending, type Item, type Op } from './ops'

/**
 * The shared shopping list, kept on the worker and copied on each device.
 * Changes show instantly, are saved on the device, and are sent to the worker in order;
 * if the device is offline they wait and go out on the next sync.
 */

const STORE = 'dash.shopping.v1'
const PASS = 'dash.shopping.passcode'

export type SyncStatus = 'ok' | 'syncing' | 'offline' | 'passcode' | 'locked' | 'full' | 'off'

interface Stored {
  server: Item[]
  pending: Op[]
  synced: number | null
}

function load(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '') as Stored
    if (Array.isArray(s.server) && Array.isArray(s.pending)) return s
  } catch {
    /* first run */
  }
  return { server: [], pending: [], synced: null }
}

class HttpError extends Error {
  status: number
  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

async function call(pass: string, method: string, path: string, body?: object): Promise<Item[]> {
  const res = await fetch(`${WORKER_URL}/list${path}`, {
    method,
    headers: { Authorization: `Bearer ${pass}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new HttpError(res.status)
  return ((await res.json()) as { items: Item[] }).items
}

export function useShopping() {
  const { tick } = useRefresh()
  const [store, setStore] = useState<Stored>(load)
  const [pass, setPassState] = useState(() => localStorage.getItem(PASS) ?? '')
  const [status, setStatus] = useState<SyncStatus>(WORKER_URL ? (pass ? 'ok' : 'passcode') : 'off')
  const busy = useRef(false)
  const again = useRef(false)
  const latest = useRef(store)

  const save = useCallback((next: Stored) => {
    latest.current = next
    localStorage.setItem(STORE, JSON.stringify(next))
    setStore(next)
  }, [])

  /** Sends waiting changes one by one, then fetches the current list. */
  const sync = useCallback(
    async (code = pass) => {
      if (!WORKER_URL || !code) return
      if (busy.current) {
        again.current = true
        return
      }
      busy.current = true
      setStatus('syncing')
      let full = false
      try {
        do {
          again.current = false
          let server = latest.current.server
          while (latest.current.pending.length) {
            const r = request(latest.current.pending[0])
            try {
              server = await call(code, r.method, r.path, r.body)
            } catch (e) {
              // A change the server refuses (bad or list full) is dropped so it can't block the rest.
              if (!(e instanceof HttpError) || e.status === 401 || e.status === 429 || e.status >= 500) throw e
              if (e.status === 409) full = true
            }
            // Re-read the queue: more changes may have been added while this one was sending.
            save({ ...latest.current, server, pending: latest.current.pending.slice(1) })
          }
          server = await call(code, 'GET', '')
          save({ server, pending: latest.current.pending, synced: Date.now() })
        } while (again.current)
        setStatus(full ? 'full' : 'ok')
      } catch (e) {
        if (e instanceof HttpError && e.status === 401) {
          localStorage.removeItem(PASS)
          setPassState('')
          setStatus('passcode')
        } else if (e instanceof HttpError && e.status === 429) setStatus('locked')
        else setStatus('offline')
      } finally {
        busy.current = false
      }
    },
    [pass, save],
  )

  // Sync when the dashboard loads, on manual/background refresh, and when the device comes back online.
  useEffect(() => {
    void sync()
  }, [sync, tick])
  useEffect(() => {
    const on = () => void sync()
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [sync])

  const change = useCallback(
    (op: Op) => {
      save({ ...latest.current, pending: [...latest.current.pending, op] })
      void sync()
    },
    [save, sync],
  )

  const setPass = useCallback(
    (code: string) => {
      localStorage.setItem(PASS, code)
      setPassState(code)
      void sync(code)
    },
    [sync],
  )

  return {
    items: sortItems(withPending(store.server, store.pending)),
    waiting: store.pending.length,
    synced: store.synced,
    status,
    sync,
    setPass,
    add: (text: string) => change({ kind: 'add', id: crypto.randomUUID(), text, at: Date.now() }),
    edit: (id: string, text: string) => change({ kind: 'edit', id, text }),
    tick: (id: string, done: boolean) => change({ kind: 'tick', id, done }),
    remove: (id: string) => change({ kind: 'delete', id }),
    clearDone: () => change({ kind: 'clearDone' }),
  }
}
