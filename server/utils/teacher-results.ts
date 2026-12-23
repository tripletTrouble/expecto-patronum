import type { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import type { ExamSnapshot, ExamSnapshotOption, ExamSnapshotQuestion } from './exam-snapshot'
import { prisma } from './prisma'

export const teacherResultQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).strict()

export const teacherResultIdSchema = z.object({
  id: z.string().cuid(),
}).strict()

export const teacherAttemptIdSchema = z.object({
  id: z.string().cuid(),
  attemptId: z.string().cuid(),
}).strict()

export type TeacherResultQuery = z.infer<typeof teacherResultQuerySchema>

type FinishedStatus = 'SUBMITTED' | 'EXPIRED'
export type ResultPredicate = 'Kurang' | 'Memadai' | 'Baik' | 'Istimewa'

const finishedStatuses: FinishedStatus[] = ['SUBMITTED', 'EXPIRED']

const resultAttemptSelect = {
  id: true,
  status: true,
  guestName: true,
  startedAt: true,
  deadlineAt: true,
  submittedAt: true,
  score: true,
  maxScore: true,
  user: { select: { name: true } },
} as const

const detailAttemptSelect = {
  id: true,
  status: true,
  guestName: true,
  startedAt: true,
  deadlineAt: true,
  submittedAt: true,
  score: true,
  maxScore: true,
  snapshot: true,
  user: { select: { name: true } },
  answers: {
    select: { questionId: true, response: true, score: true },
  },
} as const

export type TeacherResultListItem = {
  id: string
  participantName: string
  status: FinishedStatus
  score: number | null
  maxScore: number | null
  percentage: number | null
  predicate: ResultPredicate | null
  finishedAt: Date
}

export type TeacherResultQuestion = {
  questionId: string
  questionBody: string
  studentAnswer: string[]
  studentAnswerCorrect: boolean[]
  answerKey: string[]
  score: number
  maxScore: number
}

export type TeacherResultDetail = {
  id: string
  participantName: string
  status: FinishedStatus
  score: number | null
  maxScore: number | null
  percentage: number | null
  predicate: ResultPredicate | null
  startedAt: Date
  finishedAt: Date
  questions: TeacherResultQuestion[]
}

export class TeacherResultError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND',
    message: string,
  ) {
    super(message)
    this.name = 'TeacherResultError'
  }
}

function percentage(score: number | null, maxScore: number | null) {
  if (score === null || maxScore === null || maxScore <= 0) return null
  return Math.round((score / maxScore) * 10000) / 100
}

export function scorePredicate(value: number | null): ResultPredicate | null {
  if (value === null) return null
  if (value < 50) return 'Kurang'
  if (value < 76.67) return 'Memadai'
  if (value < 95) return 'Baik'
  return 'Istimewa'
}

function participantName(attempt: { user: { name: string } | null, guestName: string | null }) {
  return attempt.user?.name ?? attempt.guestName ?? 'Peserta'
}

function finishedAt(attempt: { submittedAt: Date | null, startedAt: Date, deadlineAt?: Date }) {
  return attempt.submittedAt ?? attempt.deadlineAt ?? attempt.startedAt
}

function optionById(question: ExamSnapshotQuestion) {
  return new Map(question.options.map(option => [option.id, option]))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function optionText(option: ExamSnapshotOption | undefined) {
  return option?.text ?? 'Pilihan tidak ditemukan'
}

function unanswered() {
  return ['Tidak dijawab']
}

function formatChoiceAnswer(question: ExamSnapshotQuestion, response: unknown, answerKey: boolean) {
  const ids = answerKey
    ? question.options.filter(option => option.isCorrect).map(option => option.id)
    : isStringArray(response) ? response : []
  if (ids.length === 0) return unanswered()
  const options = optionById(question)
  return ids.map(id => optionText(options.get(id)))
}

function formatTrueFalseAnswer(question: ExamSnapshotQuestion, response: unknown, answerKey: boolean) {
  const values = isRecord(response) ? response : {}
  const answers = question.options.map((option) => {
    const value = answerKey ? option.isCorrect : values[option.id]
    return `${option.text} — ${value === true ? 'Benar' : value === false ? 'Salah' : 'Tidak dijawab'}`
  })
  return answers.length > 0 ? answers : unanswered()
}

function matchingPairs(question: ExamSnapshotQuestion) {
  const rightByKey = new Map(
    question.options
      .filter(option => option.side === 'RIGHT' && option.matchKey !== null)
      .map(option => [option.matchKey!, option]),
  )
  return question.options
    .filter(option => option.side === 'LEFT')
    .map(left => ({ left, right: left.matchKey === null ? undefined : rightByKey.get(left.matchKey) }))
}

function formatMatchingAnswer(question: ExamSnapshotQuestion, response: unknown, answerKey: boolean) {
  const options = optionById(question)
  const pairs = answerKey
    ? matchingPairs(question).map(({ left, right }) => ({ leftId: left.id, rightId: right?.id }))
    : Array.isArray(response) ? response : []
  const values = pairs.flatMap((pair) => {
    if (!isRecord(pair) || typeof pair.leftId !== 'string' || typeof pair.rightId !== 'string') return []
    const left = options.get(pair.leftId)
    const right = options.get(pair.rightId)
    if (!left || !right) return []
    return [`${left.text} → ${right.text}`]
  })
  return values.length > 0 ? values : unanswered()
}

function formatStudentAnswerCorrectness(question: ExamSnapshotQuestion, response: unknown) {
  switch (question.type) {
    case 'SINGLE':
    case 'MULTIPLE': {
      const ids = isStringArray(response) ? response : []
      const options = optionById(question)
      return ids.length > 0 ? ids.map(id => options.get(id)?.isCorrect === true) : [false]
    }
    case 'TRUE_FALSE': {
      const values = isRecord(response) ? response : {}
      return question.options.map(option => values[option.id] === option.isCorrect)
    }
    case 'MATCHING': {
      const options = optionById(question)
      const pairs = Array.isArray(response) ? response : []
      const correctness = pairs.flatMap((pair) => {
        if (!isRecord(pair) || typeof pair.leftId !== 'string' || typeof pair.rightId !== 'string') return []
        const left = options.get(pair.leftId)
        const right = options.get(pair.rightId)
        if (!left || !right) return []
        return [left.matchKey !== null && left.matchKey === right.matchKey]
      })
      return correctness.length > 0 ? correctness : [false]
    }
  }
}

export function formatResultAnswer(question: ExamSnapshotQuestion, response: unknown, answerKey: boolean) {
  switch (question.type) {
    case 'SINGLE':
    case 'MULTIPLE':
      return formatChoiceAnswer(question, response, answerKey)
    case 'TRUE_FALSE':
      return formatTrueFalseAnswer(question, response, answerKey)
    case 'MATCHING':
      return formatMatchingAnswer(question, response, answerKey)
  }
}

function getSnapshot(attempt: { snapshot: Prisma.JsonValue }) {
  return attempt.snapshot as unknown as ExamSnapshot
}

export function buildTeacherResultDetail(attempt: Prisma.AttemptGetPayload<{ select: typeof detailAttemptSelect }>): TeacherResultDetail {
  const snapshot = getSnapshot(attempt)
  const answers = new Map(attempt.answers.map(answer => [answer.questionId, answer]))
  const questions = snapshot.questions.map((question) => {
    const answer = answers.get(question.id)
    const studentAnswer = formatResultAnswer(question, answer?.response, false)
    return {
      questionId: question.id,
      questionBody: question.body,
      studentAnswer,
      studentAnswerCorrect: formatStudentAnswerCorrectness(question, answer?.response),
      answerKey: formatResultAnswer(question, undefined, true),
      score: answer?.score ?? 0,
      maxScore: 1,
    }
  })
  return {
    id: attempt.id,
    participantName: participantName(attempt),
    status: attempt.status as FinishedStatus,
    score: attempt.score,
    maxScore: attempt.maxScore,
    percentage: percentage(attempt.score, attempt.maxScore),
    predicate: scorePredicate(percentage(attempt.score, attempt.maxScore)),
    startedAt: attempt.startedAt,
    finishedAt: finishedAt(attempt),
    questions,
  }
}

function toListItem(attempt: Prisma.AttemptGetPayload<{ select: typeof resultAttemptSelect }>) {
  return {
    id: attempt.id,
    participantName: participantName(attempt),
    status: attempt.status as FinishedStatus,
    score: attempt.score,
    maxScore: attempt.maxScore,
    percentage: percentage(attempt.score, attempt.maxScore),
    predicate: scorePredicate(percentage(attempt.score, attempt.maxScore)),
    finishedAt: attempt.submittedAt ?? attempt.deadlineAt ?? attempt.startedAt,
  }
}

const resultOrderBy = [
  { score: { sort: 'desc', nulls: 'last' } },
  { startedAt: 'asc' },
  { id: 'asc' },
] satisfies Prisma.AttemptOrderByWithRelationInput[]

async function getOwnedExam(teacherId: string, examId: string) {
  const exam = await prisma.exam.findFirst({
    where: { id: examId, teacherId },
    select: { id: true, title: true },
  })
  if (!exam) throw new TeacherResultError('NOT_FOUND', 'Ujian tidak ditemukan')
  return exam
}

export async function listTeacherExamResults(teacherId: string, examId: string, query: TeacherResultQuery) {
  const exam = await getOwnedExam(teacherId, examId)
  const where = { examId: exam.id, status: { in: finishedStatuses } as const }
  const skip = (query.page - 1) * query.pageSize
  const [attempts, total] = await prisma.$transaction([
    prisma.attempt.findMany({
      where,
      orderBy: resultOrderBy,
      skip,
      take: query.pageSize,
      select: resultAttemptSelect,
    }),
    prisma.attempt.count({ where }),
  ])
  return {
    exam,
    data: attempts.map(toListItem),
    pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
  }
}

export async function getTeacherExamResult(teacherId: string, examId: string, attemptId: string) {
  const exam = await getOwnedExam(teacherId, examId)
  const attempt = await prisma.attempt.findFirst({
    where: { id: attemptId, examId: exam.id, status: { in: finishedStatuses } },
    select: detailAttemptSelect,
  })
  if (!attempt) throw new TeacherResultError('NOT_FOUND', 'Hasil ujian tidak ditemukan')
  return { exam, result: buildTeacherResultDetail(attempt) }
}

function csvField(value: string | number | null | undefined) {
  const text = value == null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

export function resultsToCsv(results: readonly TeacherResultListItem[]) {
  const header = ['Nama peserta', 'Status', 'Skor', 'Nilai maksimum', 'Persentase', 'Predikat', 'Waktu selesai']
  const rows = results.map(result => [
    result.participantName,
    result.status === 'EXPIRED' ? 'Waktu habis' : 'Dikirim',
    result.score,
    result.maxScore,
    result.percentage,
    result.predicate,
    result.finishedAt.toISOString(),
  ])
  return [header, ...rows].map(row => row.map(csvField).join(',')).join('\r\n') + '\r\n'
}

export async function exportTeacherExamResults(teacherId: string, examId: string) {
  const exam = await getOwnedExam(teacherId, examId)
  const attempts = await prisma.attempt.findMany({
    where: { examId: exam.id, status: { in: finishedStatuses } },
    orderBy: resultOrderBy,
    select: resultAttemptSelect,
  })
  return { exam, csv: resultsToCsv(attempts.map(toListItem)) }
}
