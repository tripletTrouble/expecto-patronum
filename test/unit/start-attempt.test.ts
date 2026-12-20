import { createHash } from 'node:crypto'

import { Prisma } from '../../prisma/generated/prisma/client'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { guestAttemptBodySchema, startAttempt } from '../../server/utils/start-attempt'

const { findFirstExam, findUniqueAttempt, findFirstAttempt, createAttempt } = vi.hoisted(() => ({
  findFirstExam: vi.fn(),
  findUniqueAttempt: vi.fn(),
  findFirstAttempt: vi.fn(),
  createAttempt: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    exam: { findFirst: findFirstExam },
    attempt: {
      findUnique: findUniqueAttempt,
      findFirst: findFirstAttempt,
      create: createAttempt,
    },
  },
}))

const now = new Date('2026-12-15T10:00:00.000Z')
const student = { id: 'student-1', role: 'STUDENT' as const, status: 'APPROVED' as const }

function exam(access: 'ACCOUNT_ONLY' | 'GUEST_ONLY' | 'BOTH' = 'BOTH') {
  return {
    id: 'exam-1', access, durationMin: 60, shuffleQuestions: false, shuffleOptions: false,
    questions: [{ questionId: 'question-1', order: 1, question: {
      id: 'question-1', type: 'SINGLE' as const, body: '<p>Question</p>', bodyText: 'Question', explanation: null, points: 1,
      options: [{ id: 'option-1', text: 'Answer', isCorrect: true, side: null, matchKey: null, sortOrder: 0 }],
    } }],
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  findFirstExam.mockResolvedValue(exam())
  findUniqueAttempt.mockResolvedValue(null)
  findFirstAttempt.mockResolvedValue(null)
  createAttempt.mockImplementation(async ({ data, select }: { data: Record<string, unknown>, select: unknown }) => ({
    status: data.status, startedAt: data.startedAt, deadlineAt: data.deadlineAt, select,
  }))
})

describe('startAttempt', () => {
  it('creates an account attempt with a server deadline and full snapshot', async () => {
    const result = await startAttempt({ code: 'abcd2345', user: student, now })

    expect(result).toMatchObject({ status: 'IN_PROGRESS', startedAt: now, deadlineAt: new Date('2026-12-15T11:00:00.000Z'), serverTime: now })
    expect(result).not.toHaveProperty('guestToken')
    expect(createAttempt).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ examId: 'exam-1', userId: 'student-1', snapshot: expect.objectContaining({ version: 1 }) }) }))
  })

  it('resumes an existing account attempt', async () => {
    const existing = { status: 'IN_PROGRESS', startedAt: new Date('2026-12-15T09:30:00.000Z'), deadlineAt: new Date('2026-12-15T10:30:00.000Z') }
    findUniqueAttempt.mockResolvedValue(existing)

    await expect(startAttempt({ code: 'ABCD2345', user: student, now })).resolves.toMatchObject(existing)
    expect(createAttempt).not.toHaveBeenCalled()
  })

  it('rejects a finished account attempt', async () => {
    findUniqueAttempt.mockResolvedValue({ status: 'SUBMITTED', startedAt: now, deadlineAt: now })

    await expect(startAttempt({ code: 'ABCD2345', user: student, now })).rejects.toMatchObject({ code: 'FINISHED' })
  })

  it('returns the existing account attempt after a unique-constraint race', async () => {
    findUniqueAttempt
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ status: 'IN_PROGRESS', startedAt: now, deadlineAt: new Date('2026-12-15T11:00:00.000Z') })
    createAttempt.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Unique constraint', { code: 'P2002', clientVersion: '7.10.1' }))

    await expect(startAttempt({ code: 'ABCD2345', user: student, now })).resolves.toMatchObject({ status: 'IN_PROGRESS', deadlineAt: new Date('2026-12-15T11:00:00.000Z') })
  })

  it('requires an approved student for account-only exams', async () => {
    findFirstExam.mockResolvedValue(exam('ACCOUNT_ONLY'))

    await expect(startAttempt({ code: 'ABCD2345', now })).rejects.toMatchObject({ code: 'UNAUTHORIZED' })
    await expect(startAttempt({ code: 'ABCD2345', user: { ...student, role: 'TEACHER' }, now })).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('uses guest attempts for guest-only exams for approved students, teachers, and admins', async () => {
    findFirstExam.mockResolvedValue(exam('GUEST_ONLY'))

    for (const user of [student, { id: 'teacher-1', role: 'TEACHER' as const, status: 'APPROVED' as const }, { id: 'admin-1', role: 'ADMIN' as const, status: 'APPROVED' as const }]) {
      await startAttempt({ code: 'ABCD2345', user, guest: { name: 'Guest Student' }, now })
    }

    expect(createAttempt).toHaveBeenCalledTimes(3)
    expect(createAttempt.mock.calls.every(call => call[0].data.userId === undefined)).toBe(true)
  })

  it('uses a guest attempt for guest-only exams even for an approved student', async () => {
    findFirstExam.mockResolvedValue(exam('GUEST_ONLY'))

    const result = await startAttempt({ code: 'ABCD2345', user: student, guest: { name: 'Guest Student' }, now })

    expect(result).toHaveProperty('guestToken')
    expect(createAttempt).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: undefined, guestName: 'Guest Student' }) }))
  })

  it('uses guest attempts for anonymous and non-student requesters on both-mode exams', async () => {
    findFirstExam.mockResolvedValue(exam('BOTH'))

    await startAttempt({ code: 'ABCD2345', guest: { name: 'Anonymous Guest' }, now })
    await startAttempt({ code: 'ABCD2345', user: { id: 'teacher-1', role: 'TEACHER', status: 'APPROVED' }, guest: { name: 'Teacher Guest' }, now })

    expect(createAttempt).toHaveBeenCalledTimes(2)
    expect(createAttempt.mock.calls.every(call => call[0].data.userId === undefined)).toBe(true)
  })

  it('uses an account attempt for approved students on both-mode exams', async () => {
    findFirstExam.mockResolvedValue(exam('BOTH'))

    await startAttempt({ code: 'ABCD2345', user: student, guest: { name: 'Ignored guest data' }, now })

    expect(createAttempt).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: 'student-1', guestName: undefined }) }))
  })

  it('maps an unpublished exam to not found', async () => {
    findFirstExam.mockResolvedValue(null)

    await expect(startAttempt({ code: 'ABCD2345', guest: { name: 'Guest' }, now })).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('rejects a submitted guest attempt from its cookie', async () => {
    findFirstAttempt.mockResolvedValue({ status: 'SUBMITTED', startedAt: now, deadlineAt: now })

    await expect(startAttempt({ code: 'ABCD2345', cookieToken: 'submitted-cookie', guest: { name: 'Guest' }, now }))
      .rejects.toMatchObject({ code: 'GUEST_FINISHED' })
    expect(createAttempt).not.toHaveBeenCalled()
  })

  it('starts a guest attempt and stores only the token hash', async () => {
    const result = await startAttempt({ code: 'ABCD2345', guest: { name: 'Guest Student', className: 'A', number: '1' }, now })
    const token = result.guestToken!
    const data = createAttempt.mock.calls[0]![0].data

    expect(token).toMatch(/^[0-9a-f]{64}$/)
    expect(data.tokenHash).toBe(createHash('sha256').update(token).digest('hex'))
    expect(data.tokenHash).not.toBe(token)
    expect(data.guestName).toBe('Guest Student')
    expect(data.guestIdentifier).toBe('A-1')
  })

  it('resumes a guest attempt from a cookie before validating the body', async () => {
    const token = 'cookie-token'
    const existing = { status: 'IN_PROGRESS', startedAt: now, deadlineAt: new Date('2026-12-15T11:00:00.000Z') }
    findFirstAttempt.mockResolvedValue(existing)

    await expect(startAttempt({ code: 'ABCD2345', cookieToken: token, now })).resolves.toMatchObject(existing)
    expect(createAttempt).not.toHaveBeenCalled()
    expect(findFirstAttempt).toHaveBeenCalledWith(expect.objectContaining({ where: { examId: 'exam-1', tokenHash: createHash('sha256').update(token).digest('hex') } }))
  })

  it('rejects invalid guest input at the request schema boundary', () => {
    expect(guestAttemptBodySchema.safeParse({ name: '' }).success).toBe(false)
    expect(guestAttemptBodySchema.safeParse({ name: 'A'.repeat(101) }).success).toBe(false)
  })
})
