import { describe, expect, it } from 'vitest'

import { generateExamCode, normalizeExamCode } from '../../server/utils/exam-code'

describe('exam codes', () => {
  it('generates eight uppercase phone-friendly characters', () => {
    const code = generateExamCode()
    expect(code).toMatch(/^[A-Z2-9]{8}$/)
    expect(code).not.toMatch(/[01OIL]/)
  })

  it('uses the supplied random source to select characters', () => {
    expect(generateExamCode(() => Buffer.from([0, 1, 2, 3, 4, 5, 6, 7]))).toBe('ABCDEFGH')
  })

  it('normalizes valid input and rejects invalid input', () => {
    expect(normalizeExamCode(' abcd2345 ')).toBe('ABCD2345')
    expect(() => normalizeExamCode('short')).toThrow()
    expect(() => normalizeExamCode('ABCD01IL')).toThrow()
    expect(() => normalizeExamCode(' ABCD2345 extra ')).toThrow()
    expect(() => normalizeExamCode(null as unknown as string)).toThrow()
  })
})
