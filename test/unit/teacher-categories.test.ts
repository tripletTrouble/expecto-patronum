import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Prisma } from '../../prisma/generated/prisma/client'

import { CategoryError, createTeacherCategory, deleteTeacherCategory, listTeacherCategories, renameTeacherCategory } from '../../server/utils/teacher-categories'

const { findMany, findFirst, count, categoryCount, updateMany, deleteCategory, transaction, create, update } = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  count: vi.fn(),
  categoryCount: vi.fn(),
  updateMany: vi.fn(),
  deleteCategory: vi.fn(),
  transaction: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}))

vi.mock('../../server/utils/prisma', () => ({
  prisma: {
    category: { findMany, findFirst, create, update, count: categoryCount },
    question: { count },
    $transaction: transaction,
  },
}))

describe('teacher categories', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    transaction.mockImplementation(async (callback: (client: unknown) => unknown) => callback({
      category: { findFirst, count: categoryCount, delete: deleteCategory },
      question: { count, updateMany },
    }))
  })

  it('lists only the teacher categories with active question counts', async () => {
    findMany.mockResolvedValue([
      { id: 'cat-1', name: 'Aljabar', parentId: 'cat-root', createdAt: new Date('2026-01-01'), _count: { questions: 3, children: 0 } },
      { id: 'cat-2', name: 'Geometri', parentId: null, createdAt: new Date('2026-01-02'), _count: { questions: 0, children: 2 } },
    ])

    await expect(listTeacherCategories('teacher-1')).resolves.toEqual([
      { id: 'cat-1', name: 'Aljabar', parentId: 'cat-root', createdAt: new Date('2026-01-01'), questionCount: 3, childCount: 0 },
      { id: 'cat-2', name: 'Geometri', parentId: null, createdAt: new Date('2026-01-02'), questionCount: 0, childCount: 2 },
    ])
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { teacherId: 'teacher-1' },
      orderBy: { name: 'asc' },
    }))
  })

  it('blocks deletion when active questions remain', async () => {
    findFirst.mockResolvedValue({ id: 'cat-1' })
    count.mockResolvedValue(2)

    await expect(deleteTeacherCategory('teacher-1', 'cat-1')).rejects.toMatchObject({
      code: 'HAS_QUESTIONS',
      message: 'Kategori tidak dapat dihapus karena masih memiliki soal aktif',
    })
    expect(updateMany).not.toHaveBeenCalled()
    expect(deleteCategory).not.toHaveBeenCalled()
  })

  it('detaches soft-deleted questions before deleting an empty category', async () => {
    findFirst.mockResolvedValue({ id: 'cat-1' })
    count.mockResolvedValue(0)

    await expect(deleteTeacherCategory('teacher-1', 'cat-1')).resolves.toBeUndefined()
    expect(updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'cat-1', deletedAt: { not: null } },
      data: { categoryId: null },
    })
    expect(deleteCategory).toHaveBeenCalledWith({ where: { id: 'cat-1' } })
  })

  it('maps a duplicate category constraint to a domain error', async () => {
    create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' }))

    await expect(createTeacherCategory('teacher-1', 'Aljabar')).rejects.toMatchObject({
      code: 'DUPLICATE',
      message: 'Kategori dengan nama tersebut sudah ada',
    })
  })

  it('maps a duplicate rename constraint to a domain error', async () => {
    findFirst.mockResolvedValue({ id: 'cat-1' })
    update.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' }))

    await expect(renameTeacherCategory('teacher-1', 'cat-1', 'Aljabar')).rejects.toBeInstanceOf(CategoryError)
  })

  it('does not operate on another teacher category', async () => {
    findFirst.mockResolvedValue(null)

    await expect(deleteTeacherCategory('teacher-1', 'cat-2')).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(count).not.toHaveBeenCalled()
    expect(deleteCategory).not.toHaveBeenCalled()
  })

  it('creates a child category after verifying the parent belongs to the teacher', async () => {
    findFirst.mockResolvedValue({ id: 'cat-root' })
    create.mockResolvedValue({
      id: 'cat-child',
      name: 'Aljabar',
      parentId: 'cat-root',
      createdAt: new Date('2026-01-03'),
      _count: { questions: 0, children: 0 },
    })

    await expect(createTeacherCategory('teacher-1', 'Aljabar', 'cat-root')).resolves.toMatchObject({
      id: 'cat-child',
      parentId: 'cat-root',
      childCount: 0,
    })
    expect(findFirst).toHaveBeenCalledWith({
      where: { id: 'cat-root', teacherId: 'teacher-1' },
      select: { id: true, parentId: true },
    })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      data: { teacherId: 'teacher-1', name: 'Aljabar', parentId: 'cat-root' },
    }))
  })

  it('rejects a category parent owned by another teacher', async () => {
    findFirst.mockResolvedValue(null)

    await expect(createTeacherCategory('teacher-1', 'Aljabar', 'foreign-root')).rejects.toMatchObject({
      code: 'INVALID_PARENT',
      message: 'Kategori induk tidak ditemukan',
    })
    expect(create).not.toHaveBeenCalled()
  })

  it('rejects moving a category below one of its descendants', async () => {
    findFirst
      .mockResolvedValueOnce({ id: 'cat-child', parentId: 'cat-root' })
      .mockResolvedValueOnce({ id: 'cat-root', parentId: 'cat-child' })

    await expect(renameTeacherCategory('teacher-1', 'cat-child', 'Aljabar', 'cat-root')).rejects.toMatchObject({
      code: 'CYCLE',
      message: 'Kategori induk tidak valid',
    })
    expect(update).not.toHaveBeenCalled()
  })

  it('blocks deletion when child categories remain', async () => {
    findFirst.mockResolvedValue({ id: 'cat-root' })
    count.mockResolvedValue(0)
    categoryCount.mockResolvedValue(1)

    await expect(deleteTeacherCategory('teacher-1', 'cat-root')).rejects.toMatchObject({
      code: 'HAS_CHILDREN',
      message: 'Kategori tidak dapat dihapus karena masih memiliki subkategori',
    })
    expect(updateMany).not.toHaveBeenCalled()
    expect(deleteCategory).not.toHaveBeenCalled()
  })
})
