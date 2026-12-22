import { beforeEach, describe, expect, it, vi } from 'vitest'

import { buildTeacherResultDetail, formatResultAnswer, listTeacherExamResults, resultsToCsv } from '../../server/utils/teacher-results'

const { findFirstExam, findManyAttempt, countAttempt, findFirstAttempt, transaction } = vi.hoisted(() => ({
  findFirstExam: vi.fn(),
  findManyAttempt: vi.fn(),
  countAttempt: vi.fn(),
  findFirstAttempt: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findFirst: findFirstExam },
    attempt: { findMany: findManyAttempt, count: countAttempt, findFirst: findFirstAttempt },
    $transaction: transaction,
  },
}))

const examId = 'exam-1'
const query = { page: 1, pageSize: 20 }

function singleQuestion() {
  return {
    id: 'question-1',
    type: 'SINGLE' as const,
    body: '<p>Ibukota Indonesia?</p>',
    bodyText: 'Ibukota Indonesia?',
    explanation: null,
    points: 1,
    options: [
      { id: 'option-jakarta', text: '<p>Jakarta</p>', isCorrect: true, side: null, matchKey: null },
      { id: 'option-bandung', text: '<p>Bandung</p>', isCorrect: false, side: null, matchKey: null },
    ],
  }
}

describe('teacher exam results', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    transaction.mockImplementation(async (operations: Promise<unknown>[]) => Promise.all(operations))
    findFirstExam.mockResolvedValue({ id: examId, title: 'Ujian Geografi' })
    countAttempt.mockResolvedValue(1)
  })

  it('lists only finalized attempts for the owned exam', async () => {
    const startedAt = new Date('2026-06-01T10:00:00.000Z')
    findManyAttempt.mockResolvedValue([{
      id: 'attempt-1',
      status: 'SUBMITTED',
      guestName: null,
      startedAt,
      submittedAt: new Date('2026-06-01T10:30:00.000Z'),
      score: 2,
      maxScore: 3,
      user: { name: 'Sinta' },
    }])

    await expect(listTeacherExamResults('teacher-1', examId, query)).resolves.toMatchObject({
      exam: { id: examId, title: 'Ujian Geografi' },
      data: [{ id: 'attempt-1', participantName: 'Sinta', score: 2, maxScore: 3, percentage: 66.67 }],
      pagination: { total: 1, totalPages: 1 },
    })
    expect(findFirstExam).toHaveBeenCalledWith({ where: { id: examId, teacherId: 'teacher-1' }, select: { id: true, title: true } })
    expect(findManyAttempt).toHaveBeenCalledWith(expect.objectContaining({
      where: { examId, status: { in: ['SUBMITTED', 'EXPIRED'] } },
      skip: 0,
      take: 20,
    }))
  })

  it('does not reveal another teacher exam or attempt', async () => {
    findFirstExam.mockResolvedValue(null)
    await expect(listTeacherExamResults('other-teacher', examId, query)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(findManyAttempt).not.toHaveBeenCalled()

    findFirstExam.mockResolvedValue({ id: examId, title: 'Ujian Geografi' })
    findFirstAttempt.mockResolvedValue(null)
    await expect(import('../../server/utils/teacher-results').then(({ getTeacherExamResult }) => getTeacherExamResult('teacher-1', examId, 'attempt-2'))).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('formats the answer key and saved answer from the immutable snapshot', () => {
    const question = singleQuestion()
    expect(formatResultAnswer(question, ['option-bandung'], false)).toEqual(['<p>Bandung</p>'])
    expect(formatResultAnswer(question, ['option-bandung'], true)).toEqual(['<p>Jakarta</p>'])
    expect(formatResultAnswer(question, [], false)).toEqual(['Tidak dijawab'])
  })

  it('builds a three-column detail for true-false and matching questions', () => {
    const trueFalse = {
      id: 'question-true-false',
      type: 'TRUE_FALSE' as const,
      body: '<p>Pernyataan</p>',
      bodyText: 'Pernyataan',
      explanation: null,
      points: 1,
      options: [
        { id: 'statement-1', text: '<p>Air membeku pada 0°C</p>', isCorrect: true, side: null, matchKey: null },
        { id: 'statement-2', text: '<p>Matahari mengelilingi bumi</p>', isCorrect: false, side: null, matchKey: null },
      ],
    }
    const matching = {
      id: 'question-matching',
      type: 'MATCHING' as const,
      body: '<p>Pasangkan</p>',
      bodyText: 'Pasangkan',
      explanation: null,
      points: 1,
      options: [
        { id: 'left-1', text: '<p>Satu</p>', isCorrect: false, side: 'LEFT', matchKey: 'one' },
        { id: 'right-1', text: '<p>1</p>', isCorrect: false, side: 'RIGHT', matchKey: 'one' },
      ],
    }
    expect(formatResultAnswer(trueFalse, { 'statement-1': true, 'statement-2': true }, false)).toEqual([
      '<p>Air membeku pada 0°C</p> — Benar',
      '<p>Matahari mengelilingi bumi</p> — Benar',
    ])
    expect(formatResultAnswer(trueFalse, undefined, true)).toEqual([
      '<p>Air membeku pada 0°C</p> — Benar',
      '<p>Matahari mengelilingi bumi</p> — Salah',
    ])
    expect(formatResultAnswer(matching, [{ leftId: 'left-1', rightId: 'right-1' }], false)).toEqual(['<p>Satu</p> → <p>1</p>'])
    expect(formatResultAnswer(matching, undefined, true)).toEqual(['<p>Satu</p> → <p>1</p>'])
  })

  it('maps answer scores and participant identity in detail', () => {
    const attempt = {
      id: 'attempt-1',
      status: 'SUBMITTED',
      guestName: null,
      startedAt: new Date('2026-06-01T10:00:00.000Z'),
      submittedAt: new Date('2026-06-01T10:30:00.000Z'),
      score: 1,
      maxScore: 1,
      snapshot: { version: 1, questions: [singleQuestion()] },
      user: { name: 'Sinta' },
      answers: [{ questionId: 'question-1', response: ['option-jakarta'], score: 1 }],
    }
    expect(buildTeacherResultDetail(attempt as never)).toMatchObject({
      participantName: 'Sinta',
      questions: [{ questionId: 'question-1', studentAnswer: ['<p>Jakarta</p>'], answerKey: ['<p>Jakarta</p>'], score: 1, maxScore: 1 }],
    })
  })

  it('escapes CSV fields and includes finalized result summaries', () => {
    const csv = resultsToCsv([{
      id: 'attempt-1',
      participantName: 'Sinta "A"',
      status: 'EXPIRED',
      score: 1,
      maxScore: 2,
      percentage: 50,
      predicate: 'Memadai',
      finishedAt: new Date('2026-06-01T10:30:00.000Z'),
    }])
    expect(csv).toBe('"Nama peserta","Status","Skor","Nilai maksimum","Persentase","Predikat","Waktu selesai"\r\n"Sinta ""A""","Waktu habis","1","2","50","Memadai","2026-06-01T10:30:00.000Z"\r\n')
  })
})
