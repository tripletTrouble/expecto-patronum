import { describe, expect, it } from 'vitest'

import { examSettingsSchema } from '../../shared/exam-settings'

const validSettings = {
  title: 'Ujian Matematika',
  description: null,
  durationMin: 60,
  access: 'BOTH' as const,
  shuffleQuestions: true,
  shuffleOptions: false,
}

describe('exam settings schema', () => {
  it('accepts the settings contract used by the form and API', () => {
    expect(examSettingsSchema.safeParse(validSettings).success).toBe(true)
  })

  it('rejects unknown fields that could change exam ownership or lifecycle', () => {
    expect(examSettingsSchema.safeParse({ ...validSettings, status: 'PUBLISHED' }).success).toBe(false)
    expect(examSettingsSchema.safeParse({ ...validSettings, teacherId: 'teacher-1' }).success).toBe(false)
  })

  it('enforces the server-defined duration limits', () => {
    expect(examSettingsSchema.safeParse({ ...validSettings, durationMin: 0 }).success).toBe(false)
    expect(examSettingsSchema.safeParse({ ...validSettings, durationMin: 481 }).success).toBe(false)
  })
})
