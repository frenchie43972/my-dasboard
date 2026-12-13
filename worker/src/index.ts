// Cloudflare Worker for the dashboard.
// - GET /           train status: reads the official JR East and Keikyu pages (no key), cached 3 minutes.
// - /list...        the household's shared shopping list, stored in D1, behind a passcode.
import {
  addItem,
  clearDone,
  cleanText,
  deleteItem,
  listItems,
  lockedOut,
  purgeOld,
  recordFail,
  sameSecret,
  updateItem,
  validId,
} from './list'
import { classify, parseJrDetail, parseJrOverview, parseKeikyu, type Line } from './parse'

interface Env {
  ALLOWED_ORIGINS: string
  /** Set with `wrangler secret put LIST_PASSCODE`; never in the repo. */
  LIST_PASSCODE?: string
  DB: D1Database
}

const UA = 'personal-dashboard (train status for one household)'
const CACHE_SECONDS = 180

const JR_OVERVIEW = 'https://traininfo.jreast.co.jp/train_info/kanto.aspx'
const JR_YOKOSUKA = 'https://traininfo.jreast.co.jp/train_info/line.aspx?gid=1&lineid=yokosukaline'
const KEIKYU = 'https://unkou.keikyu.co.jp/'

async function page(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, cf: { cacheTtl: 60 } })
  if (!res.ok) throw new Error(`${url} ${res.status}`)
  return res.text()
}

async function jrYokosuka(): Promise<Line> {
  const base: Omit<Line, 'status' | 'text'> = { id: 'jr-yokosuka', name: { en: 'JR Yokosuka Line', ja: 'JR横須賀線' }, url: JR_YOKOSUKA }
  try {
    const text = parseJrOverview(await page(JR_OVERVIEW), '横須賀線')
    const status = classify(text)
    const detail = status === 'normal' || status === 'unknown' ? undefined : parseJrDetail(await page(JR_YOKOSUKA).catch(() => ''))
    return { ...base, status, text, detail }
  } catch {
    return { ...base, status: 'unknown', text: '' }
  }
}

async function keikyu(): Promise<Line> {
  const base: Omit<Line, 'status' | 'text'> = { id: 'keikyu', name: { en: 'Keikyu Lines', ja: '京急線' }, url: KEIKYU }
  try {
    const text = parseKeikyu(await page(KEIKYU))
    return { ...base, status: classify(text), text }
  } catch {
    return { ...base, status: 'unknown', text: '' }
  }
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  return allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' }
}

const json = (body: unknown, status: number, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } })

async function list(req: Request, env: Env, path: string[], h: Record<string, string>): Promise<Response> {
  if (!env.LIST_PASSCODE) return json({ error: 'not-configured' }, 503, h)
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown'
  const now = Date.now()
  if (await lockedOut(env.DB, ip, now)) return json({ error: 'locked' }, 429, h)
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!sameSecret(given, env.LIST_PASSCODE)) {
    await recordFail(env.DB, ip, now)
    return json({ error: 'passcode' }, 401, h)
  }

  const body = req.method === 'GET' || req.method === 'DELETE' ? {} : ((await req.json().catch(() => ({}))) as Record<string, unknown>)
  const [, id] = path // ['list', id?]
  if (req.method === 'GET' && !id) return json({ items: await listItems(env.DB) }, 200, h)

  if (req.method === 'POST' && id === 'clear-done') await clearDone(env.DB, now)
  else if (req.method === 'POST' && !id) {
    const text = cleanText(body.text)
    if (!validId(body.id) || !text) return json({ error: 'bad-item' }, 400, h)
    if ((await addItem(env.DB, body.id, text, now)) === 'full') return json({ error: 'full' }, 409, h)
  } else if (req.method === 'PATCH' && validId(id)) {
    const text = body.text === undefined ? undefined : cleanText(body.text)
    if (text === null || (body.done !== undefined && typeof body.done !== 'boolean')) return json({ error: 'bad-item' }, 400, h)
    await updateItem(env.DB, id, { text, done: body.done as boolean | undefined }, now)
  } else if (req.method === 'DELETE' && validId(id)) await deleteItem(env.DB, id, now)
  else return json({ error: 'not-found' }, 404, h)

  // Tidy up items deleted more than 14 days ago; a failure here doesn't matter.
  await purgeOld(env.DB, now).catch(() => {})
  return json({ items: await listItems(env.DB) }, 200, h)
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const h = cors(req, env)
    if (req.method === 'OPTIONS')
      return new Response(null, {
        headers: { ...h, 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' },
      })
    const path = new URL(req.url).pathname.split('/').filter(Boolean)
    if (path[0] === 'list') return list(req, env, path, h)
    if (req.method !== 'GET') return new Response('Method not allowed', { status: 405 })

    const cache = caches.default
    const key = new Request(new URL('/trains', req.url).toString())
    let res = await cache.match(key)
    if (!res) {
      const lines = await Promise.all([jrYokosuka(), keikyu()])
      res = new Response(JSON.stringify({ checked: Date.now(), lines }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` },
      })
      ctx.waitUntil(cache.put(key, res.clone()))
    }
    const out = new Response(res.body, res)
    for (const [k, v] of Object.entries(cors(req, env))) out.headers.set(k, v)
    return out
  },
}
