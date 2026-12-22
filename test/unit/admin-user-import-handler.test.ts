import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getHeader, readBody, requireRole, previewStudentImport, commitStudentImport, StudentImportCsvError, StudentImportDuplicateEmailError, StudentImportInvalidDataError } = vi.hoisted(() => ({
  getHeader: vi.fn(),
  readBody: vi.fn(),
  requireRole: vi.fn(),
  previewStudentImport: vi.fn(),
  commitStudentImport: vi.fn(),
  StudentImportCsvError: class StudentImportCsvError extends Error {},
  StudentImportDuplicateEmailError: class StudentImportDuplicateEmailError extends Error {},
  StudentImportInvalidDataError: class StudentImportInvalidDataError extends Error {
    constructor(public readonly preview: unknown) {
      super('Data CSV tidak valid')
    }
  },
}))

vi.mock('h3', () => ({ getHeader, readBody }))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/admin-user-import', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/utils/admin-user-import')>()
  return {
    ...actual,
    previewStudentImport,
    commitStudentImport,
    StudentImportCsvError,
    StudentImportDuplicateEmailError,
    StudentImportInvalidDataError,
  }
})

const validCsv = 'Nama,Email,Password\nBudi,budi@example.test,password123'
const preview = {
  rows: [{ line: 2, name: 'Budi', email: 'budi@example.test' }],
  summary: { total: 1, valid: 1, invalid: 0 },
}

describe('admin student CSV import endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    getHeader.mockReturnValue(undefined)
    readBody.mockResolvedValue({ csv: validCsv })
    requireRole.mockResolvedValue({ role: 'ADMIN', status: 'APPROVED' })
    previewStudentImport.mockResolvedValue(preview)
    commitStudentImport.mockResolvedValue({ created: 1, students: [] })
  })

  it.each([
    ['preview', '../../server/api/admin/users/import/preview.post', previewStudentImport],
    ['commit', '../../server/api/admin/users/import/commit.post', commitStudentImport],
  ])('requires an approved admin for %s', async (_name, path, service) => {
    requireRole.mockRejectedValue({ statusCode: 403, message: 'Forbidden' })
    const handler = (await import(path)).default

    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 403 })
    expect(requireRole).toHaveBeenCalledWith({}, ['ADMIN'])
    expect(service).not.toHaveBeenCalled()
  })

  it('returns the preview after authorization without writing', async () => {
    const handler = (await import('../../server/api/admin/users/import/preview.post')).default

    await expect(handler({} as never)).resolves.toEqual(preview)
    expect(previewStudentImport).toHaveBeenCalledWith(validCsv)
    expect(commitStudentImport).not.toHaveBeenCalled()
  })

  it('rejects oversized requests and malformed bodies', async () => {
    const handler = (await import('../../server/api/admin/users/import/preview.post')).default

    getHeader.mockReturnValue('999999')
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 413 })

    getHeader.mockReturnValue(undefined)
    readBody.mockResolvedValue({ csv: validCsv, role: 'ADMIN' })
    await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 400 })
    expect(previewStudentImport).not.toHaveBeenCalled()
  })

  it('maps CSV parse errors and invalid commit data to 400, and duplicates to 409', async () => {
    const previewHandler = (await import('../../server/api/admin/users/import/preview.post')).default
    const commitHandler = (await import('../../server/api/admin/users/import/commit.post')).default

    previewStudentImport.mockRejectedValue(new StudentImportCsvError('Kolom CSV wajib tepat'))
    await expect(previewHandler({} as never)).rejects.toMatchObject({ statusCode: 400, message: 'Kolom CSV wajib tepat' })

    commitStudentImport.mockRejectedValue(new StudentImportInvalidDataError(preview))
    await expect(commitHandler({} as never)).rejects.toMatchObject({ statusCode: 400, data: preview })

    commitStudentImport.mockRejectedValue(new StudentImportDuplicateEmailError(['budi@example.test']))
    await expect(commitHandler({} as never)).rejects.toMatchObject({ statusCode: 409 })
  })
})
