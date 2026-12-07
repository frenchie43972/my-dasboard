import { useEffect, useRef, useState } from 'react'
import { useRefresh } from './refresh'

interface Entry<T> {
  at: number
  data: T
}

export interface CachedState<T> {
  data: T | null
  error: Error | null
  loading: boolean
  updatedAt: number | null
}

const PREFIX = 'dash.cache.'

function read<T>(key: string): Entry<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as Entry<T>) : null
  } catch {
    return null
  }
}

function write<T>(key: string, data: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), data }))
  } catch {
    // Storage full: drop old cache entries and carry on without caching.
    Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => localStorage.removeItem(k))
  }
}

/**
 * Shows cached data instantly, then refetches when the cache is older than `ttlMs`,
 * when the global refresh fires, or every `pollMs` while the tab is visible.
 * Data must be JSON-serialisable (use epoch numbers, not Date objects).
 */
export function useCachedData<T>(
  key: string | null,
  fetcher: (signal: AbortSignal) => Promise<T>,
  ttlMs: number,
  pollMs?: number,
): CachedState<T> {
  const { tick } = useRefresh()
  const cached = key ? read<T>(key) : null
  const [state, setState] = useState<CachedState<T>>({
    data: cached?.data ?? null,
    error: null,
    loading: false,
    updatedAt: cached?.at ?? null,
  })
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const lastTick = useRef(tick)
  const [poll, setPoll] = useState(0)
  const lastPoll = useRef(poll)

  useEffect(() => {
    if (!pollMs) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setPoll((p) => p + 1)
    }, pollMs)
    return () => window.clearInterval(id)
  }, [pollMs])

  useEffect(() => {
    if (!key) {
      setState({ data: null, error: null, loading: false, updatedAt: null })
      return
    }
    const entry = read<T>(key)
    const forced = tick !== lastTick.current || poll !== lastPoll.current
    lastTick.current = tick
    lastPoll.current = poll
    setState({ data: entry?.data ?? null, error: null, loading: false, updatedAt: entry?.at ?? null })
    if (entry && !forced && Date.now() - entry.at < ttlMs) return

    const ctrl = new AbortController()
    setState((s) => ({ ...s, loading: true }))
    fetcherRef
      .current(ctrl.signal)
      .then((data) => {
        write(key, data)
        setState({ data, error: null, loading: false, updatedAt: Date.now() })
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return
        setState((s) => ({ ...s, loading: false, error: err instanceof Error ? err : new Error(String(err)) }))
      })
    return () => ctrl.abort()
  }, [key, ttlMs, tick, poll])

  return state
}
