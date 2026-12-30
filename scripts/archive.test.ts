import { describe, expect, it } from 'vitest'
import { cell, hourKey, PageChanged, parseDailyGust, parseHourly } from './archive'

const td = (cells: (string | number)[]) => `<tr class="mtx" style="text-align:right;">${cells.map((c) => `<td class="data_0_0">${c}</td>`).join('')}</tr>`
const page = (head: string, rows: string) => `<table id="tablefix1" class="data2_s"><tr class="mtx">${head}</tr>${rows}</table>`

const HOURLY =
  '<th>時</th><th>降水量<br>(mm)</th><th>気温<br>(℃)</th><th>露点<br>温度<br>(℃)</th><th>蒸気圧<br>(hPa)</th><th>湿度<br>(％)</th><th>風速・風向</th>' +
  '<th>日照<br>時間<br>(h)</th><th>雪</th></tr><tr class="mtx"><th>平均風速<br>(m/s)</th><th>風向</th><th>降雪<br>(cm)</th><th>積雪<br>(cm)</th>'
const hours = (edit: (i: number) => (string | number)[] = () => []) =>
  Array.from({ length: 24 }, (_, i) => {
    const row = [i + 1, '0.0', '25.4', '24.2', '30.2', 93, '4.1', '南南西', '', '///', '///']
    edit(i).forEach((v, k) => (row[k + 1] = v))
    return td(row)
  }).join('')

describe('JMA past-weather pages', () => {
  it('reads numbers and the marks JMA uses', () => {
    expect([cell('3.5'), cell('-0.2'), cell('3.5 )'), cell('--')]).toEqual([3.5, -0.2, 3.5, 0])
    expect([cell(''), cell('×'), cell('///'), cell('3.5 ]')]).toEqual([null, null, null, null])
    expect(() => cell('abc')).toThrow(PageChanged)
  })

  it('reads 24 hours of rain and temperature', () => {
    const r = parseHourly(page(HOURLY, hours((i) => (i === 2 ? ['1.5', '-0.4'] : i === 3 ? ['×', '///'] : []))))
    expect(r).toHaveLength(24)
    expect(r![2]).toEqual({ precip: 1.5, temp: -0.4 })
    expect(r![3]).toEqual({ precip: null, temp: null })
  })

  it('tells "not published yet" apart from a changed page', () => {
    expect(parseHourly('<p>閲覧可能な日は、昨日2026年12月29日までです。</p>')).toBeNull()
    expect(() => parseHourly('<p>メンテナンス中</p>')).toThrow(PageChanged)
    expect(() => parseHourly(page(HOURLY.replace('降水量', '日射量'), hours()))).toThrow('headings')
    expect(() => parseHourly(page(HOURLY, hours().replace('<td class="data_0_0">///</td></tr>', '</tr>')))).toThrow('columns')
    expect(() => parseHourly(page(HOURLY, hours((i) => (i === 0 ? ['0.0', '930'] : []))))).toThrow('out of range')
  })

  it('reads the peak gust per day in km/h', () => {
    const head = '<th>日</th><th>降水量</th><th>気温</th><th>湿度</th><th>風向・風速</th><th>日照時間(h)</th><th>雪</th></tr><tr><th>最大</th><th>最大瞬間</th>'
    const day = (d: number, gust: string) => td([d, 0, 0, 0, 17, 21, 13, 67, 43, 5, 13.7, '南西', gust, '西南西', '南南西', 9.3, '///', '///'])
    expect(parseDailyGust(page(head, day(1, '23.0') + day(2, '///')))).toEqual({ 1: 82.8, 2: null })
  })

  it('keys hours by their end in UTC', () => {
    expect(hourKey(Date.parse('2026-12-07T15:00:00+09:00'))).toBe('2026-12-07T06:00:00Z')
  })
})
