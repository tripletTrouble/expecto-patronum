import { describe, expect, it } from 'vitest'

import { guestAttemptBodySchema } from '../../shared/exam-attempt'

describe('guest attempt body schema', () => {
  it('trims valid guest details', () => {
    expect(guestAttemptBodySchema.parse({ name: '  Sari  ', identifier: '  XI IPA 1 ' })).toEqual({
      name: 'Sari',
      identifier: 'XI IPA 1',
    })
  })

  it('rejects an empty name and unknown fields', () => {
    expect(guestAttemptBodySchema.safeParse({ name: '   ' }).success).toBe(false)
    expect(guestAttemptBodySchema.safeParse({ name: 'Sari', extra: 'value' }).success).toBe(false)
  })
})
