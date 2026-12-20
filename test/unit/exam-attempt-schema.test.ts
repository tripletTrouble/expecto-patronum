import { describe, expect, it } from 'vitest'

import { buildGuestIdentifier, guestAttemptBodySchema } from '../../shared/exam-attempt'

describe('guest attempt body schema', () => {
  it('trims valid guest details and combines class and number', () => {
    const parsed = guestAttemptBodySchema.parse({ name: '  Sari  ', className: '  6A ', number: ' 12 ' })
    expect(parsed).toEqual({
      name: 'Sari',
      className: '6A',
      number: '12',
    })
    expect(buildGuestIdentifier(parsed)).toBe('6A-12')
  })

  it('rejects an empty name and unknown fields', () => {
    expect(guestAttemptBodySchema.safeParse({ name: '   ' }).success).toBe(false)
    expect(guestAttemptBodySchema.safeParse({ name: 'Sari', extra: 'value' }).success).toBe(false)
  })

  it('requires class and number together when either is provided', () => {
    expect(guestAttemptBodySchema.safeParse({ name: 'Sari', className: '6A' }).success).toBe(false)
    expect(guestAttemptBodySchema.safeParse({ name: 'Sari', number: '12' }).success).toBe(false)
  })
})
