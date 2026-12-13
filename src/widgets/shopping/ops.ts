// Shopping list changes, applied on the device first and then sent to the worker in order.
// Pure, so the same rules can show changes instantly and replay them after a sync.

export interface Item {
  id: string
  text: string
  done: boolean
  created: number
  updated: number
}

export type Op =
  | { kind: 'add'; id: string; text: string; at: number }
  | { kind: 'edit'; id: string; text: string }
  | { kind: 'tick'; id: string; done: boolean }
  | { kind: 'delete'; id: string }
  | { kind: 'clearDone' }

export function applyOp(items: Item[], op: Op): Item[] {
  switch (op.kind) {
    case 'add':
      return items.some((i) => i.id === op.id) ? items : [...items, { id: op.id, text: op.text, done: false, created: op.at, updated: op.at }]
    case 'edit':
      return items.map((i) => (i.id === op.id ? { ...i, text: op.text } : i))
    case 'tick':
      return items.map((i) => (i.id === op.id ? { ...i, done: op.done } : i))
    case 'delete':
      return items.filter((i) => i.id !== op.id)
    case 'clearDone':
      return items.filter((i) => !i.done)
  }
}

/** What the device should show: the last list from the server plus changes not yet sent. */
export const withPending = (server: Item[], pending: Op[]) => pending.reduce(applyOp, server)

/** Still to buy first (oldest first), then ticked items. */
export const sortItems = (items: Item[]) => [...items].sort((a, b) => Number(a.done) - Number(b.done) || a.created - b.created)

/** The request that sends one change to the worker. */
export function request(op: Op): { method: string; path: string; body?: object } {
  switch (op.kind) {
    case 'add':
      return { method: 'POST', path: '', body: { id: op.id, text: op.text } }
    case 'edit':
      return { method: 'PATCH', path: `/${op.id}`, body: { text: op.text } }
    case 'tick':
      return { method: 'PATCH', path: `/${op.id}`, body: { done: op.done } }
    case 'delete':
      return { method: 'DELETE', path: `/${op.id}` }
    case 'clearDone':
      return { method: 'POST', path: '/clear-done' }
  }
}
