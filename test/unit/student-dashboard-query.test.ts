import { beforeEach, describe, expect, it, vi } from 'vitest'

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }))

vi.mock('../../server/utils/prisma', () => ({ prisma: { attempt: { findMany } } }))

describe('student dashboard queries', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    findMany.mockResolvedValue([])
  })

  it('filters attempts by the authenticated student and selects only dashboard fields', async () => {
    const { getStudentAttempts } = await import('../../server/utils/student-dashboard')

    await getStudentAttempts('student-1')

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: 'student-1' },
      orderBy: { startedAt: 'desc' },
      select: expect.objectContaining({
        id: true,
        status: true,
        score: true,
        maxScore: true,
        exam: expect.objectContaining({ select: { title: true, code: true } }),
      }),
    }))
    expect(findMany.mock.calls[0]?.[0].select).not.toHaveProperty('snapshot')
  })
})
