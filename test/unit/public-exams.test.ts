import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getPublicExamInfo } from '../../server/utils/public-exams'

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }))

vi.mock('../../server/utils/prisma', () => ({ prisma: { exam: { findFirst } } }))

describe('public exam information', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns the limited information for a published exam', async () => {
    findFirst.mockResolvedValue({
      title: 'Ujian Matematika',
      description: 'Bab aljabar',
      durationMin: 60,
      access: 'BOTH',
      _count: { questions: 12 },
    })

    await expect(getPublicExamInfo(' abcd2345 ')).resolves.toEqual({
      title: 'Ujian Matematika',
      description: 'Bab aljabar',
      duration: 60,
      questionCount: 12,
      access: 'BOTH',
    })
    expect(findFirst).toHaveBeenCalledWith({
      where: { code: 'ABCD2345', status: 'PUBLISHED' },
      select: {
        title: true,
        description: true,
        durationMin: true,
        access: true,
        _count: { select: { questions: true } },
      },
    })
  })

  it.each([
    ['an unknown code', null],
    ['an unpublished exam', null],
  ])('returns null for %s', async (_case, result) => {
    findFirst.mockResolvedValue(result)
    await expect(getPublicExamInfo('ABCD2345')).resolves.toBeNull()
  })

  it('rejects an invalid code without querying the database', async () => {
    await expect(getPublicExamInfo('invalid')).resolves.toBeNull()
    expect(findFirst).not.toHaveBeenCalled()
  })
})
