// Shopping list: request checks and the database work. Validation is pure so it can be tested.

export interface Item {
  id: string
  text: string
  done: boolean
  created: number // epoch ms
  updated: number // epoch ms
}

export const MAX_ITEMS = 300
export const MAX_TEXT = 200
/** Deleted items are kept this long so an accident can be undone by hand, then removed. */
export const KEEP_DELETED_MS = 14 * 86400e3
/** Wrong passcodes allowed per address in one window before it is locked out. */
export const MAX_FAILS = 10
export const FAIL_WINDOW_MS = 15 * 60e3

const ID = /^[A-Za-z0-9-]{8,64}$/

export function cleanText(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, ' ').trim()
  return t && t.length <= MAX_TEXT ? t : null
}

export const validId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)

/** Compares two strings in time that doesn't depend on where they differ. */
export function sameSecret(a: string, b: string): boolean {
  const enc = new TextEncoder()
  const x = enc.encode(a)
  const y = enc.encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

interface Row {
  id: string
  text: string
  done: number
  created: number
  updated: number
}
const toItem = (r: Row): Item => ({ id: r.id, text: r.text, done: !!r.done, created: r.created, updated: r.updated })

export async function listItems(db: D1Database): Promise<Item[]> {
  const { results } = await db
    .prepare('SELECT id, text, done, created, updated FROM items WHERE deleted IS NULL ORDER BY done, created')
    .all<Row>()
  return results.map(toItem)
}

/** Adds an item. The id comes from the device, so sending the same add twice is harmless. */
export async function addItem(db: D1Database, id: string, text: string, now: number): Promise<'ok' | 'full'> {
  const count = await db.prepare('SELECT COUNT(*) AS n FROM items WHERE deleted IS NULL').first<{ n: number }>()
  if ((count?.n ?? 0) >= MAX_ITEMS) return 'full'
  await db
    .prepare('INSERT OR IGNORE INTO items (id, text, done, created, updated) VALUES (?, ?, 0, ?, ?)')
    .bind(id, text, now, now)
    .run()
  return 'ok'
}

export async function updateItem(db: D1Database, id: string, change: { text?: string; done?: boolean }, now: number) {
  if (change.text != null) await db.prepare('UPDATE items SET text = ?, updated = ? WHERE id = ?').bind(change.text, now, id).run()
  if (change.done != null) await db.prepare('UPDATE items SET done = ?, updated = ? WHERE id = ?').bind(change.done ? 1 : 0, now, id).run()
}

export async function deleteItem(db: D1Database, id: string, now: number) {
  await db.prepare('UPDATE items SET deleted = ?, updated = ? WHERE id = ?').bind(now, now, id).run()
}

export async function clearDone(db: D1Database, now: number) {
  await db.prepare('UPDATE items SET deleted = ?, updated = ? WHERE done = 1 AND deleted IS NULL').bind(now, now).run()
}

export async function purgeOld(db: D1Database, now: number) {
  await db.prepare('DELETE FROM items WHERE deleted IS NOT NULL AND deleted < ?').bind(now - KEEP_DELETED_MS).run()
}

/** True when this address has guessed wrong too often recently. */
export async function lockedOut(db: D1Database, ip: string, now: number): Promise<boolean> {
  const row = await db.prepare('SELECT count, since FROM fails WHERE ip = ?').bind(ip).first<{ count: number; since: number }>()
  return !!row && now - row.since < FAIL_WINDOW_MS && row.count >= MAX_FAILS
}

export async function recordFail(db: D1Database, ip: string, now: number) {
  await db
    .prepare(
      `INSERT INTO fails (ip, count, since) VALUES (?1, 1, ?2)
       ON CONFLICT(ip) DO UPDATE SET
         count = CASE WHEN ?2 - since < ?3 THEN count + 1 ELSE 1 END,
         since = CASE WHEN ?2 - since < ?3 THEN since ELSE ?2 END`,
    )
    .bind(ip, now, FAIL_WINDOW_MS)
    .run()
}
