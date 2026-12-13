import { describe, expect, it } from 'vitest'
import { MAX_TEXT, cleanText, sameSecret, validId } from './list'

describe('shopping list checks', () => {
  it('cleans item text and rejects empty or too long', () => {
    expect(cleanText('  milk   2L ')).toBe('milk 2L')
    expect(cleanText('   ')).toBeNull()
    expect(cleanText(42)).toBeNull()
    expect(cleanText('x'.repeat(MAX_TEXT + 1))).toBeNull()
  })
  it('accepts device-made ids only', () => {
    expect(validId('3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f')).toBe(true)
    expect(validId('short')).toBe(false)
    expect(validId('../etc/passwd')).toBe(false)
  })
  it('compares passcodes exactly', () => {
    expect(sameSecret('abc123', 'abc123')).toBe(true)
    expect(sameSecret('abc123', 'abc124')).toBe(false)
    expect(sameSecret('abc', 'abc123')).toBe(false)
    expect(sameSecret('', 'abc')).toBe(false)
  })
})
