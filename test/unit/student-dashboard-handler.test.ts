import { beforeEach, describe, expect, it, vi } from 'vitest'

const { requireRole, getStudentDashboard, setHeader } = vi.hoisted(() => ({
  requireRole: vi.fn(),
  getStudentDashboard: vi.fn(),
  setHeader: vi.fn(),
}))

vi.mock('h3', () => ({ setHeader }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/student-dashboard', () => ({ getStudentDashboard }))

describe('student dashboard endpoint', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    requireRole.mockResolvedValue({ id: 'student-1', role: 'STUDENT' })
    getStudentDashboard.mockResolvedValue({
      summary: { totalAttempts: 2, highestPercentage: 90, lowestPercentage: 70, averagePercentage: 80 },
      attempts: [],
    })
  })

  it('requires an approved student and returns the dashboard summary', async () => {
    const handler = (await import('../../server/api/student/dashboard.get')).default

    await expect(handler({} as never)).resolves.toEqual({
      summary: { totalAttempts: 2, highestPercentage: 90, lowestPercentage: 70, averagePercentage: 80 },
      attempts: [],
    })
    expect(requireRole).toHaveBeenCalledWith({}, ['STUDENT'])
    expect(setHeader).toHaveBeenCalledWith({}, 'Cache-Control', 'no-store')
    expect(getStudentDashboard).toHaveBeenCalledWith('student-1')
  })
})
