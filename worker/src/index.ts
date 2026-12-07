// Cloudflare Worker: reads the official JR East and Keikyu status pages and returns small JSON.
// No API key needed. Responses are cached for 3 minutes so the operators' sites see little traffic.
import { classify, parseJrDetail, parseJrOverview, parseKeikyu, type Line } from './parse'

interface Env {
  ALLOWED_ORIGINS: string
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

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { headers: { ...cors(req, env), 'Access-Control-Allow-Methods': 'GET' } })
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
