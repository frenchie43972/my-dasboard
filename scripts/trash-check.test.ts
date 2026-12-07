import { describe, expect, it } from 'vitest'
import { nextCalendarName } from './trash-check'

describe('trash calendar check', () => {
  it('names the next calendar file', () => {
    expect(nextCalendarName('26-27kita')).toBe('27-28kita')
    expect(nextCalendarName('09-10kita')).toBe('10-11kita')
  })
})
