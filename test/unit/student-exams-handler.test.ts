import { beforeEach, describe, expect, it, vi } from 'vitest'

const { requireRole, getStudentAttempts, setHeader } = vi.hoisted(() => ({
  requireRole: vi.fn(),
  getStudentAttempts: vi.fn(),
  setHeader: vi.fn(),
}))

vi.mock('h3', () => ({ setHeader }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/student-dashboard', () => ({ getStudentAttempts }))

describe('student exams endpoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    requireRole.mockResolvedValue({ id: 'student-1', role: 'STUDENT' })
    getStudentAttempts.mockResolvedValue([{ id: 'attempt-1', action: 'RESULT' }])
  })

  it('returns only the authenticated student attempts', async () => {
    const handler = (await import('../../server/api/student/exams.get')).default

    await expect(handler({} as never)).resolves.toEqual({ data: [{ id: 'attempt-1', action: 'RESULT' }] })
    expect(requireRole).toHaveBeenCalledWith({}, ['STUDENT'])
    expect(setHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'no-store')
    expect(getStudentAttempts).toHaveBeenCalledWith('student-1')
  })
})
