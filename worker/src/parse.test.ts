import { describe, expect, it } from 'vitest'
import { classify, parseJrDetail, parseJrOverview, parseKeikyu } from './parse'

const jr = `<span class="traininfo-routes__name">横須賀線</span>
  <span class="traininfo-routes__tag_wrap"></span></p>
  <a href="/x" class="traininfo-routes__info"><p class="traininfo-routes__status delay">
  <span>遅延</span></p></a>`

describe('train parsers', () => {
  it('classifies status text', () => {
    expect(classify('平常運転')).toBe('normal')
    expect(classify('京急線は平常通り運転しています。')).toBe('normal')
    expect(classify('遅延')).toBe('delay')
    expect(classify('運転見合わせ')).toBe('suspended')
    expect(classify('')).toBe('unknown')
  })
  it('reads the JR overview pill', () => {
    expect(parseJrOverview(jr, '横須賀線')).toBe('遅延')
    expect(parseJrOverview(jr, '湘南新宿ライン')).toBe('')
  })
  it('reads JR detail text without the pill', () => {
    const html = `<ul class="traininfo-line-info"><li><p class="traininfo-line-info__status delay"><span>遅延</span></p><p>人身事故の影響で、遅れが出ています。</p></li></ul>`
    expect(parseJrDetail(html)).toBe('人身事故の影響で、遅れが出ています。')
  })
  it('reads the Keikyu headline', () => {
    expect(parseKeikyu(`<p class="info-block_text">\n<a href="x">京急線は平常通り運転しています。\n<br/>\n</a></p>`)).toBe('京急線は平常通り運転しています。')
  })
})
