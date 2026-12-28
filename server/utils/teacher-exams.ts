import { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import { generateExamCode } from './exam-code'
import { prisma } from './prisma'
import { computeQuestionPoints } from './question-points'
import { examSettingsSchema } from '#shared/exam-settings'

const MAX_CODE_RETRIES = 5
export const MAX_EXAM_QUESTIONS = 100

export const examIdSchema = z.object({ id: z.string().cuid() }).strict()

export const examBodySchema = examSettingsSchema

export const examQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).strict()

export const examQuestionsSchema = z.array(z.string().cuid()).max(MAX_EXAM_QUESTIONS, `Ujian tidak dapat memiliki lebih dari ${MAX_EXAM_QUESTIONS} soal`).superRefine((ids, context) => {
  if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: 'Soal tidak boleh dipilih lebih dari sekali' })
})

const listSelect = {
  id: true,
  title: true,
  status: true,
  code: true,
  durationMin: true,
  updatedAt: true,
  _count: { select: { questions: true } },
} as const

const detailSelect = {
  id: true,
  title: true,
  description: true,
  code: true,
  durationMin: true,
  access: true,
  shuffleQuestions: true,
  shuffleOptions: true,
  status: true,
  firstPublishedAt: true,
  createdAt: true,
  updatedAt: true,
  questions: {
    orderBy: { order: 'asc' as const },
    select: {
      questionId: true,
      order: true,
      question: {
        select: {
          id: true,
          type: true,
          body: true,
          bodyText: true,
          explanation: true,
          points: true,
          options: {
            orderBy: { sortOrder: 'asc' as const },
            select: { id: true, text: true, isCorrect: true, side: true, matchKey: true, sortOrder: true },
          },
        },
      },
    },
  },
} as const

export class TeacherExamError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'PUBLISHED' | 'CODE_UNAVAILABLE' | 'QUESTION_NOT_FOUND' | 'QUESTIONS_IN_USE' | 'INVALID_FOR_PUBLICATION',
    message: string,
  ) {
    super(message)
    this.name = 'TeacherExamError'
  }
}

export type PublicationProblem = { code: 'NO_QUESTIONS' | 'INVALID_DURATION' | 'QUESTION_NOT_FOUND', message: string }

export async function publishTeacherExam(teacherId: string, id: string) {
  const exam = await prisma.exam.findFirst({
    where: { id, teacherId },
    select: { status: true, durationMin: true, firstPublishedAt: true, questions: { select: { questionId: true, question: { select: { id: true, teacherId: true, deletedAt: true } } } } },
  })
  if (!exam) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
  const problems: PublicationProblem[] = []
  if (exam.questions.length === 0) problems.push({ code: 'NO_QUESTIONS', message: 'Ujian harus memiliki setidaknya satu soal' })
  if (exam.durationMin < 1 || exam.durationMin > 480) problems.push({ code: 'INVALID_DURATION', message: 'Durasi ujian harus antara 1 dan 480 menit' })
  if (exam.questions.some(({ question }) => !question || question.teacherId !== teacherId || question.deletedAt !== null)) problems.push({ code: 'QUESTION_NOT_FOUND', message: 'Salah satu soal tidak ditemukan atau bukan milik Anda' })
  if (problems.length > 0) throw new TeacherExamError('INVALID_FOR_PUBLICATION', JSON.stringify(problems))
  return prisma.exam.update({
    where: { id, teacherId },
    data: { status: 'PUBLISHED', ...(exam.firstPublishedAt ? {} : { firstPublishedAt: new Date() }) },
    select: { id: true, status: true, firstPublishedAt: true },
  })
}

export async function unpublishTeacherExam(teacherId: string, id: string) {
  const exam = await prisma.exam.findFirst({ where: { id, teacherId }, select: { id: true } })
  if (!exam) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
  return prisma.exam.update({ where: { id, teacherId }, data: { status: 'DRAFT' }, select: { id: true, status: true, firstPublishedAt: true } })
}

type ExamBody = z.infer<typeof examBodySchema>
type ExamQuery = z.infer<typeof examQuerySchema>
type ExamQuestions = z.infer<typeof examQuestionsSchema>

function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

function isRecordNotFoundError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025'
}

async function createWithUniqueCode(teacherId: string, body: ExamBody) {
  for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt++) {
    try {
      return await prisma.exam.create({
        data: { teacherId, ...body, code: generateExamCode() },
        select: detailSelect,
      })
    }
    catch (error: unknown) {
      if (!isUniqueConstraintError(error)) throw error
      if (attempt === MAX_CODE_RETRIES - 1) {
        console.error('exam code generation exhausted after database collisions')
        throw new TeacherExamError('CODE_UNAVAILABLE', 'Kode ujian tidak dapat dibuat')
      }
    }
  }
  throw new TeacherExamError('CODE_UNAVAILABLE', 'Kode ujian tidak dapat dibuat')
}

export async function createTeacherExam(teacherId: string, body: ExamBody) {
  return createWithUniqueCode(teacherId, body)
}

export async function listTeacherExams(teacherId: string, query: ExamQuery) {
  const skip = (query.page - 1) * query.pageSize
  const where = { teacherId }
  const [exams, total] = await prisma.$transaction([
    prisma.exam.findMany({ where, orderBy: { updatedAt: 'desc' }, skip, take: query.pageSize, select: listSelect }),
    prisma.exam.count({ where }),
  ])

  return {
    data: exams.map(({ _count, ...exam }) => ({ ...exam, questionCount: _count.questions })),
    pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
  }
}

export async function getTeacherExam(teacherId: string, id: string) {
  const exam = await prisma.exam.findFirst({ where: { id, teacherId }, select: detailSelect })
  if (!exam) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
  return {
    ...exam,
    questions: exam.questions.map(({ questionId, order, question }) => ({
      id: questionId,
      order,
      type: question.type,
      body: question.body,
      bodyText: question.bodyText,
      points: computeQuestionPoints(question),
      options: question.options,
    })),
    questionCount: exam.questions.length,
    totalScore: exam.questions.reduce((total, item) => total + computeQuestionPoints(item.question), 0),
  }
}

export async function updateTeacherExam(teacherId: string, id: string, body: ExamBody) {
  try {
    return await prisma.exam.update({ where: { id, teacherId, status: 'DRAFT' }, data: body, select: detailSelect })
  }
  catch (error: unknown) {
    if (!isRecordNotFoundError(error)) throw error
    const existing = await prisma.exam.findFirst({ where: { id, teacherId }, select: { status: true } })
    if (!existing) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
    throw new TeacherExamError('PUBLISHED', 'Ujian yang sudah dipublikasikan tidak dapat diubah')
  }
}

export async function deleteTeacherExam(teacherId: string, id: string) {
  try {
    await prisma.$transaction(async (transaction) => {
      const exam = await transaction.exam.findFirst({
        where: { id, teacherId },
        select: { status: true },
      })
      if (!exam) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
      if (exam.status !== 'DRAFT') throw new TeacherExamError('PUBLISHED', 'Ujian yang sedang dipublikasikan tidak dapat dihapus')

      await transaction.attempt.deleteMany({ where: { examId: id } })
      await transaction.exam.delete({ where: { id, teacherId, status: 'DRAFT' } })
    })
  }
  catch (error: unknown) {
    if (!isRecordNotFoundError(error)) throw error
    const existing = await prisma.exam.findFirst({ where: { id, teacherId }, select: { status: true } })
    if (!existing) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
    throw new TeacherExamError('PUBLISHED', 'Ujian yang sedang dipublikasikan tidak dapat dihapus')
  }
}

function questionPreview(bodyText: string) {
  return bodyText.length > 160 ? `${bodyText.slice(0, 157)}...` : bodyText
}

export async function setTeacherExamQuestions(teacherId: string, examId: string, questionIds: ExamQuestions) {
  const exam = await prisma.exam.findFirst({ where: { id: examId, teacherId }, select: { status: true } })
  if (!exam) throw new TeacherExamError('NOT_FOUND', 'Ujian tidak ditemukan')
  if (exam.status !== 'DRAFT') throw new TeacherExamError('PUBLISHED', 'Ujian yang sudah dipublikasikan tidak dapat diubah')

  return prisma.$transaction(async (transaction) => {
    const questions = await transaction.question.findMany({
      where: { id: { in: questionIds }, teacherId, deletedAt: null },
      select: {
        id: true,
        type: true,
        bodyText: true,
        options: { select: { isCorrect: true, side: true } },
      },
    })
    if (questions.length !== questionIds.length) throw new TeacherExamError('QUESTION_NOT_FOUND', 'Salah satu soal tidak ditemukan atau bukan milik Anda')

    const byId = new Map(questions.map(question => [question.id, question]))
    await transaction.examQuestion.deleteMany({ where: { examId } })
    if (questionIds.length > 0) {
      await transaction.examQuestion.createMany({
        data: questionIds.map((questionId, index) => ({ examId, questionId, order: index + 1 })),
      })
    }

    return {
      questions: questionIds.map((questionId) => {
        const question = byId.get(questionId)!
        return { id: question.id, type: question.type, preview: questionPreview(question.bodyText) }
      }),
      totalScore: questionIds.reduce((total, questionId) => {
        const question = byId.get(questionId)!
        return total + computeQuestionPoints({ type: question.type, options: question.options })
      }, 0),
    }
  })
}
