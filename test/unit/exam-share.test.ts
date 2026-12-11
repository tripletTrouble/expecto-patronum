import { describe, expect, it } from 'vitest'

import { buildExamShareLink } from '../../app/utils/exam-share'

describe('exam share links', () => {
  it('builds the public exam path without using a request host', () => {
    expect(buildExamShareLink('https://ujian.example.com/', 'ABCD2345')).toBe('https://ujian.example.com/exam/ABCD2345')
  })

  it('returns no link when the public base URL is not configured', () => {
    expect(buildExamShareLink('', 'ABCD2345')).toBe('')
  })
})
