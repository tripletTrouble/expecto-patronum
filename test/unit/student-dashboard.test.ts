import { describe, expect, it } from 'vitest'

import {
  summarizeStudentAttempts,
  toStudentAttemptView,
  type StudentAttemptRecord,
} from '../../server/utils/student-dashboard'

const now = new Date('2026-12-20T12:00:00.000Z')

function attempt(overrides: Partial<StudentAttemptRecord> = {}): StudentAttemptRecord {
  return {
    id: 'attempt-1',
    status: 'SUBMITTED',
    score: 8,
    maxScore: 10,
    startedAt: new Date('2026-12-20T10:00:00.000Z'),
    deadlineAt: new Date('2026-12-20T11:00:00.000Z'),
    exam: { title: 'Matematika', code: 'MATH2026' },
    ...overrides,
  }
}

describe('student dashboard data', () => {
  it('summarizes attempt count and graded percentages', () => {
    const summary = summarizeStudentAttempts([
      attempt({ id: 'one', score: 8, maxScore: 10 }),
      attempt({ id: 'two', score: 6, maxScore: 10 }),
      attempt({ id: 'three', status: 'IN_PROGRESS', score: null, maxScore: null }),
    ])

    expect(summary).toEqual({
      totalAttempts: 3,
      highestPercentage: 80,
      lowestPercentage: 60,
      averagePercentage: 70,
    })
  })

  it('returns empty score cards when no attempt has been graded', () => {
    expect(summarizeStudentAttempts([
      attempt({ status: 'IN_PROGRESS', score: null, maxScore: null }),
    ])).toEqual({
      totalAttempts: 1,
      highestPercentage: null,
      lowestPercentage: null,
      averagePercentage: null,
    })
  })

  it('keeps an unfinished attempt in the expiry grace period resumable', () => {
    const view = toStudentAttemptView(attempt({
      status: 'IN_PROGRESS',
      score: null,
      maxScore: null,
      deadlineAt: new Date('2026-12-20T11:00:00.000Z'),
    }), new Date('2026-12-20T11:00:05.000Z'))

    expect(view).toMatchObject({
      status: 'IN_PROGRESS',
      isExpired: false,
      action: 'CONTINUE',
    })
  })

  it('marks an unfinished attempt after the expiry grace period as a result action', () => {
    const view = toStudentAttemptView(attempt({
      status: 'IN_PROGRESS',
      score: null,
      maxScore: null,
      deadlineAt: new Date('2026-12-20T11:00:00.000Z'),
    }), new Date('2026-12-20T11:00:06.000Z'))

    expect(view).toMatchObject({
      status: 'IN_PROGRESS',
      isExpired: true,
      action: 'RESULT',
      score: null,
      percentage: null,
    })
  })

  it('marks a current unfinished attempt as resumable', () => {
    const view = toStudentAttemptView(attempt({
      status: 'IN_PROGRESS',
      score: null,
      maxScore: null,
      deadlineAt: new Date('2026-12-20T13:00:00.000Z'),
    }), now)

    expect(view).toMatchObject({
      status: 'IN_PROGRESS',
      isExpired: false,
      action: 'CONTINUE',
    })
  })

  it('returns a finished attempt as a result action with its percentage', () => {
    const view = toStudentAttemptView(attempt(), now)

    expect(view).toMatchObject({
      status: 'SUBMITTED',
      isExpired: false,
      action: 'RESULT',
      score: 8,
      maxScore: 10,
      percentage: 80,
    })
  })
})
