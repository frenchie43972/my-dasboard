import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/** Background refresh interval: every 3 hours, plus on load, on demand, and when the tab comes back after that long. */
export const REFRESH_MS = 3 * 60 * 60 * 1000

interface Ctx {
  /** Increments on every forced refresh; data hooks bypass their cache when it changes. */
  tick: number
  refresh: () => void
}

const RefreshContext = createContext<Ctx | null>(null)

export function RefreshProvider({ children }: { children: ReactNode }) {
  const [tick, setTick] = useState(0)
  const last = useRef(Date.now())

  const refresh = useCallback(() => {
    last.current = Date.now()
    setTick((t) => t + 1)
  }, [])

  useEffect(() => {
    const id = window.setInterval(refresh, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - last.current > REFRESH_MS) refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  return <RefreshContext.Provider value={{ tick, refresh }}>{children}</RefreshContext.Provider>
}

export function useRefresh() {
  const ctx = useContext(RefreshContext)
  if (!ctx) throw new Error('useRefresh outside RefreshProvider')
  return ctx
}
