import { FINALIZE_GRACE_MS } from './finalize-attempt'
import { prisma } from './prisma'

export type StudentAttemptRecord = {
  id: string
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'
  score: number | null
  maxScore: number | null
  startedAt: Date
  deadlineAt: Date
  exam: {
    title: string
    code: string
  }
}

export type StudentAttemptView = {
  id: string
  exam: StudentAttemptRecord['exam']
  status: StudentAttemptRecord['status']
  score: number | null
  maxScore: number | null
  percentage: number | null
  startedAt: Date
  deadlineAt: Date
  isExpired: boolean
  action: 'CONTINUE' | 'RESULT'
}

export type StudentDashboardSummary = {
  totalAttempts: number
  highestPercentage: number | null
  lowestPercentage: number | null
  averagePercentage: number | null
}

const attemptSelect = {
  id: true,
  status: true,
  score: true,
  maxScore: true,
  startedAt: true,
  deadlineAt: true,
  exam: { select: { title: true, code: true } },
} as const

function percentage(score: number | null, maxScore: number | null) {
  if (score === null || maxScore === null || maxScore <= 0) return null
  return score / maxScore * 100
}

function rounded(value: number) {
  return Math.round(value * 100) / 100
}

export function summarizeStudentAttempts(attempts: readonly StudentAttemptRecord[]): StudentDashboardSummary {
  const percentages = attempts
    .map(attempt => percentage(attempt.score, attempt.maxScore))
    .filter((value): value is number => value !== null)

  if (percentages.length === 0) {
    return {
      totalAttempts: attempts.length,
      highestPercentage: null,
      lowestPercentage: null,
      averagePercentage: null,
    }
  }

  return {
    totalAttempts: attempts.length,
    highestPercentage: rounded(Math.max(...percentages)),
    lowestPercentage: rounded(Math.min(...percentages)),
    averagePercentage: rounded(percentages.reduce((total, value) => total + value, 0) / percentages.length),
  }
}

export function toStudentAttemptView(attempt: StudentAttemptRecord, now = new Date()): StudentAttemptView {
  const isExpired = attempt.status === 'IN_PROGRESS'
    && attempt.deadlineAt.getTime() + FINALIZE_GRACE_MS < now.getTime()
  const isFinished = attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED' || isExpired

  return {
    id: attempt.id,
    exam: attempt.exam,
    status: attempt.status,
    score: attempt.score,
    maxScore: attempt.maxScore,
    percentage: percentage(attempt.score, attempt.maxScore),
    startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt,
    isExpired,
    action: isFinished ? 'RESULT' : 'CONTINUE',
  }
}

export async function getStudentAttempts(userId: string, now = new Date()) {
  const attempts = await prisma.attempt.findMany({
    where: { userId },
    orderBy: { startedAt: 'desc' },
    select: attemptSelect,
  })

  return attempts.map(attempt => toStudentAttemptView(attempt, now))
}

export async function getStudentDashboard(userId: string, now = new Date()) {
  const attempts = await prisma.attempt.findMany({
    where: { userId },
    orderBy: { startedAt: 'desc' },
    select: attemptSelect,
  })

  return {
    summary: summarizeStudentAttempts(attempts),
    attempts: attempts.map(attempt => toStudentAttemptView(attempt, now)),
  }
}
