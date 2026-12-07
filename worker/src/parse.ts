// Pure parsers for the official status pages. Kept separate from the worker so they can be tested.

export type Status = 'normal' | 'delay' | 'suspended' | 'other' | 'unknown'

export interface Line {
  id: string
  name: { en: string; ja: string }
  status: Status
  /** Short Japanese status text as the operator wrote it. */
  text: string
  /** Longer explanation, when the operator gives one. */
  detail?: string
  url: string
}

const strip = (html: string) =>
  html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

/** Classifies an operator's Japanese status text. */
export function classify(text: string): Status {
  if (!text) return 'unknown'
  if (/平常/.test(text)) return 'normal'
  if (/見合わせ|運休|運転中止|不通/.test(text)) return 'suspended'
  if (/遅れ|遅延|ダイヤ.*乱れ|直通運転.*中止/.test(text)) return 'delay'
  return 'other'
}

/** JR East Kanto overview page: the status pill for one line, by its Japanese name. */
export function parseJrOverview(html: string, lineJa: string): string {
  const i = html.indexOf(`traininfo-routes__name">${lineJa}</span>`)
  if (i < 0) return ''
  const m = /traininfo-routes__status[^"]*">\s*<span>([^<]*)<\/span>/.exec(html.slice(i, i + 3000))
  return m ? strip(m[1]) : ''
}

/** JR East line page: everything in the status box except the status pill itself. */
export function parseJrDetail(html: string): string | undefined {
  const m = /<ul class="traininfo-line-info">([\s\S]*?)<\/ul>/.exec(html)
  if (!m) return undefined
  const body = strip(m[1].replace(/<p class="traininfo-line-info__status[\s\S]*?<\/p>/, ''))
  return body || undefined
}

/** Keikyu status page: the network-wide headline. */
export function parseKeikyu(html: string): string {
  const m = /class="info-block_text">\s*(?:<a[^>]*>)?([\s\S]*?)(?:<\/a>|<\/p>)/.exec(html)
  return m ? strip(m[1]) : ''
}
