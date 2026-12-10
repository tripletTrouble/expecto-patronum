import { beforeEach, describe, expect, it, vi } from 'vitest'

import { examQuestionsSchema, MAX_EXAM_QUESTIONS, setTeacherExamQuestions, TeacherExamError } from '../../server/utils/teacher-exams'

const { findFirst, findMany, deleteMany, createMany, transaction } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  deleteMany: vi.fn(),
  createMany: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findFirst },
    $transaction: transaction,
  },
}))

describe('teacher exam questions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    transaction.mockImplementation(async (callback: (client: unknown) => unknown) => callback({
      question: { findMany },
      examQuestion: { deleteMany, createMany },
    }))
  })

  it('replaces questions in the requested order and returns a safe summary', async () => {
    findFirst.mockResolvedValue({ status: 'DRAFT' })
    findMany.mockResolvedValue([
      { id: 'question-1', type: 'SINGLE', bodyText: 'Pertanyaan pertama', options: [{ isCorrect: true }] },
      { id: 'question-2', type: 'MULTIPLE', bodyText: 'Pertanyaan kedua', options: [{ isCorrect: true }, { isCorrect: true }, { isCorrect: true }] },
    ])

    await expect(setTeacherExamQuestions('teacher-1', 'exam-1', ['question-2', 'question-1'])).resolves.toEqual({
      questions: [
        { id: 'question-2', type: 'MULTIPLE', preview: 'Pertanyaan kedua' },
        { id: 'question-1', type: 'SINGLE', preview: 'Pertanyaan pertama' },
      ],
      totalScore: 4,
    })
    expect(deleteMany).toHaveBeenCalledWith({ where: { examId: 'exam-1' } })
    expect(createMany).toHaveBeenCalledWith({ data: [
      { examId: 'exam-1', questionId: 'question-2', order: 1 },
      { examId: 'exam-1', questionId: 'question-1', order: 2 },
    ] })
  })

  it('allows removing all questions', async () => {
    findFirst.mockResolvedValue({ status: 'DRAFT' })
    findMany.mockResolvedValue([])

    await expect(setTeacherExamQuestions('teacher-1', 'exam-1', [])).resolves.toEqual({ questions: [], totalScore: 0 })
    expect(deleteMany).toHaveBeenCalled()
    expect(createMany).not.toHaveBeenCalled()
  })

  it('rejects a missing or foreign question without changing the exam list', async () => {
    findFirst.mockResolvedValue({ status: 'DRAFT' })
    findMany.mockResolvedValue([])

    await expect(setTeacherExamQuestions('teacher-1', 'exam-1', ['question-1'])).rejects.toMatchObject({ code: 'QUESTION_NOT_FOUND' })
    expect(deleteMany).not.toHaveBeenCalled()
  })

  it('rejects another teacher exam and published exams', async () => {
    findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ status: 'PUBLISHED' })
    await expect(setTeacherExamQuestions('teacher-1', 'exam-1', [])).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(setTeacherExamQuestions('teacher-1', 'exam-1', [])).rejects.toMatchObject({ code: 'PUBLISHED' })
    expect(transaction).not.toHaveBeenCalled()
  })

  it('exposes typed lifecycle errors', () => {
    expect(new TeacherExamError('QUESTION_NOT_FOUND', 'invalid')).toBeInstanceOf(Error)
  })

  it('rejects duplicate IDs and lists longer than the configured maximum', () => {
    expect(examQuestionsSchema.safeParse(['question-1', 'question-1']).success).toBe(false)
    expect(examQuestionsSchema.safeParse(Array.from({ length: MAX_EXAM_QUESTIONS + 1 }, (_, index) => `ckz5h0p8x0000s0m4b3q7${String(index).padStart(2, '0')}`)).success).toBe(false)
  })
})
