import { describe, expect, it } from 'vitest'

import { generateExamCode, normalizeExamCode } from '../../server/utils/exam-code'

describe('exam codes', () => {
  it('generates eight uppercase phone-friendly characters', () => {
    const code = generateExamCode()
    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(code).not.toMatch(/[01OIL]/)
  })

  it('normalizes valid input and rejects invalid input', () => {
    expect(normalizeExamCode(' abcd2345 ')).toBe('ABCD2345')
    expect(() => normalizeExamCode('short')).toThrow()
    expect(() => normalizeExamCode('ABCD01IL')).toThrow()
  })
})
