import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '../../prisma/generated/prisma/client'

import {
  MAX_IMPORT_ROWS,
  previewStudentImport,
  commitStudentImport,
  StudentImportCsvError,
  StudentImportDuplicateEmailError,
  StudentImportInvalidDataError,
} from '../../server/utils/admin-user-import'

const { createMany, findMany, transaction, hashPassword } = vi.hoisted(() => ({
  createMany: vi.fn(),
  findMany: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: { user: { createMany, findMany }, $transaction: transaction },
}))

const csv = [
  'Nama,Email,Password',
  'Budi Santoso,budi@example.test,password123',
  '"Siti, Aminah",SITI@Example.TEST,secretpass',
].join('\r\n')

describe('admin student CSV import', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('hashPassword', hashPassword)
    hashPassword.mockResolvedValue('hashed-password')
    findMany.mockResolvedValue([])
    createMany.mockResolvedValue({ count: 2 })
    transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) => callback({
      user: { findMany, createMany },
    }))
  })

  it('parses quoted fields, CRLF, BOM and normalizes email in the preview without exposing passwords', async () => {
    const preview = await previewStudentImport(`\uFEFF${csv}`)

    expect(preview).toEqual({
      rows: [
        { line: 2, name: 'Budi Santoso', email: 'budi@example.test' },
        { line: 3, name: 'Siti, Aminah', email: 'siti@example.test' },
      ],
      summary: { total: 2, valid: 2, invalid: 0 },
    })
    expect(JSON.stringify(preview)).not.toContain('password123')
    expect(JSON.stringify(preview)).not.toContain('secretpass')
    expect(findMany).toHaveBeenCalledWith({
      where: { email: { in: ['budi@example.test', 'siti@example.test'] } },
      select: { email: true },
    })
  })

  it('reports validation errors, CSV duplicates and already-registered emails per row', async () => {
    findMany.mockResolvedValue([{ email: 'budi@example.test' }])
    const preview = await previewStudentImport([
      'nama,email,password',
      'Budi,budi@example.test,password123',
      'Budi,budi@example.test,password123',
      ',invalid@example.test,short',
    ].join('\n'))

    expect(preview.summary).toEqual({ total: 3, valid: 0, invalid: 3 })
    expect(preview.rows[0].error).toBe('Email sudah terdaftar')
    expect(preview.rows[1].error).toContain('duplikat')
    expect(preview.rows[2].error).toBe('Nama wajib diisi')
  })

  it('flags rows with the wrong number of columns and counts quoted multiline rows correctly', async () => {
    const preview = await previewStudentImport([
      'Nama,Email,Password',
      'Budi,budi@example.test,password123,ekstra',
      '"Siti\nAminah",siti@example.test,password123',
      '',
      'Andi,andi@example.test,password123',
    ].join('\n'))

    expect(preview.summary).toEqual({ total: 3, valid: 2, invalid: 1 })
    expect(preview.rows[0].error).toBe('Jumlah kolom harus tepat 3')
    expect(preview.rows[1]).toEqual({ line: 3, name: 'Siti\nAminah', email: 'siti@example.test' })
    expect(preview.rows[2].line).toBe(6)
  })

  it('rejects malformed headers, unbalanced quotes, too many rows and oversized CSV', async () => {
    await expect(previewStudentImport('Nama,Email,Role\nA,a@b.test,ADMIN')).rejects.toBeInstanceOf(StudentImportCsvError)
    await expect(previewStudentImport('Nama,Email,Password\n"Broken,a@b.test,password123')).rejects.toBeInstanceOf(StudentImportCsvError)
    await expect(previewStudentImport('Nama,Email,Password\n"a"b",a@b.test,password123')).rejects.toBeInstanceOf(StudentImportCsvError)

    const tooManyRows = ['Nama,Email,Password', ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `Siswa ${i},siswa${i}@example.test,password123`)].join('\n')
    await expect(previewStudentImport(tooManyRows)).rejects.toBeInstanceOf(StudentImportCsvError)
    await expect(previewStudentImport('Nama,Email,Password\n' + 'a'.repeat(256 * 1024))).rejects.toBeInstanceOf(StudentImportCsvError)
  })

  it('hashes passwords and creates approved students in a transaction', async () => {
    await expect(commitStudentImport(csv)).resolves.toEqual({
      created: 2,
      students: [
        { name: 'Budi Santoso', email: 'budi@example.test', role: 'STUDENT', status: 'APPROVED' },
        { name: 'Siti, Aminah', email: 'siti@example.test', role: 'STUDENT', status: 'APPROVED' },
      ],
    })
    expect(hashPassword).toHaveBeenCalledWith('password123')
    expect(hashPassword).toHaveBeenCalledWith('secretpass')
    expect(createMany).toHaveBeenCalledWith({
      data: [
        { name: 'Budi Santoso', email: 'budi@example.test', passwordHash: 'hashed-password', role: 'STUDENT', status: 'APPROVED' },
        { name: 'Siti, Aminah', email: 'siti@example.test', passwordHash: 'hashed-password', role: 'STUDENT', status: 'APPROVED' },
      ],
    })
    expect(transaction).toHaveBeenCalledTimes(1)
  })

  it('does not hash passwords or write when any row is invalid', async () => {
    const invalidCsv = [
      'Nama,Email,Password',
      'Budi,budi@example.test,password123',
      'Budi,not-an-email,password123',
    ].join('\n')

    await expect(commitStudentImport(invalidCsv)).rejects.toBeInstanceOf(StudentImportInvalidDataError)
    expect(hashPassword).not.toHaveBeenCalled()
    expect(createMany).not.toHaveBeenCalled()
  })

  it('rejects duplicate emails appearing between validation and insert', async () => {
    findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ email: 'budi@example.test' }])

    await expect(commitStudentImport(csv)).rejects.toBeInstanceOf(StudentImportDuplicateEmailError)
    expect(createMany).not.toHaveBeenCalled()
  })

  it('converts a Prisma unique conflict into a safe domain error', async () => {
    createMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('Duplicate email', {
      code: 'P2002',
      clientVersion: '6.0.0',
    }))

    await expect(commitStudentImport(csv)).rejects.toBeInstanceOf(StudentImportDuplicateEmailError)
  })
})
