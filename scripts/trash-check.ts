// Monthly: has Zushi published the next north/east trash calendar?
// Usage: npx tsx scripts/trash-check.ts <data-dir>
// Writes <data-dir>/trash-check.json and prints FOUND=<url> when a new calendar exists.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { TRASH } from '../src/widgets/trash/schedule'

const PAGE = 'https://www.city.zushi.kanagawa.jp/kurashi/gomirecycle/1002014/1002016.html'

/** "26-27kita" → "27-28kita". */
export function nextCalendarName(current: string): string {
  const m = /^(\d{2})-(\d{2})kita$/.exec(current)
  if (!m) throw new Error(`unexpected calendar name ${current}`)
  const a = Number(m[1]) + 1
  const b = Number(m[2]) + 1
  return `${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}kita`
}

async function main() {
  const dir = process.argv[2]
  if (!dir) throw new Error('usage: trash-check.ts <data-dir>')
  const html = await (await fetch(PAGE, { headers: { 'User-Agent': 'personal-dashboard-collector' } })).text()
  const next = nextCalendarName(TRASH.calendarFile)
  const match = new RegExp(`href="([^"]*${next}[^"]*\\.pdf)"`).exec(html)
  const url = match ? new URL(match[1], PAGE).toString() : undefined
  writeFileSync(join(dir, 'trash-check.json'), JSON.stringify({ checked: new Date().toISOString(), found: !!url, url, looking: next }))
  console.log(url ? `FOUND=${url}` : `No ${next} calendar yet`)
}

if (process.argv[1]?.includes('trash-check')) {
  main().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
