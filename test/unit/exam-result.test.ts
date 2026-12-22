import { describe, expect, it } from 'vitest'

import { formatExamAttemptLabel, formatExamResult } from '../../app/utils/exam-result'

describe('exam result display', () => {
  it('shows the percentage score without a percent sign and the correct-answer count', () => {
    expect(formatExamResult({ score: 10, maxScore: 20, percentage: 50 })).toEqual({
      score: '50',
      correctAnswers: '10 dari 20',
    })
  })

  it('formats finished-attempt labels without a percent sign', () => {
    expect(formatExamAttemptLabel({ score: 8, maxScore: 10, percentage: 80 })).toBe('80 (Jawaban benar: 8 dari 10)')
  })

  it('keeps unfinished attempts ungraded', () => {
    expect(formatExamAttemptLabel({ score: null, maxScore: null, percentage: null })).toBe('Belum dinilai')
  })
})
