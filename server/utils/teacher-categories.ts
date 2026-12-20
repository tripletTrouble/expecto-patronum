import { Prisma } from '../../prisma/generated/prisma/client'
import { z } from 'zod'

import { prisma } from './prisma'

export const categoryIdSchema = z.object({ id: z.string().cuid() }).strict()

export const categoryBodySchema = z.object({
  name: z.string().trim().min(1, 'Nama kategori wajib diisi').max(100, 'Nama kategori terlalu panjang'),
  parentId: z.string().cuid('Kategori induk tidak valid').nullable().optional(),
}).strict()

export const categoryQuerySchema = z.object({
  search: z.string().trim().max(100, 'Pencarian kategori terlalu panjang').optional(),
}).strict()

const categorySelect = {
  id: true,
  parentId: true,
  name: true,
  createdAt: true,
  _count: {
    select: {
      questions: { where: { deletedAt: null } },
      children: true,
    },
  },
} as const

export class CategoryError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'DUPLICATE' | 'HAS_QUESTIONS' | 'HAS_CHILDREN' | 'INVALID_PARENT' | 'CYCLE',
    message: string,
  ) {
    super(message)
    this.name = 'CategoryError'
  }
}

function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

type CategoryQuery = z.infer<typeof categoryQuerySchema>

function serializeCategory(category: {
  id: string
  parentId: string | null
  name: string
  createdAt: Date
  _count: { questions: number, children: number }
}) {
  return {
    id: category.id,
    parentId: category.parentId,
    name: category.name,
    createdAt: category.createdAt,
    questionCount: category._count.questions,
    childCount: category._count.children,
  }
}

async function assertValidParent(teacherId: string, categoryId: string | null, parentId: string | null) {
  let currentId = parentId
  const visited = new Set<string>()

  while (currentId) {
    if (currentId === categoryId || visited.has(currentId)) {
      throw new CategoryError('CYCLE', 'Kategori induk tidak valid')
    }
    visited.add(currentId)

    const parent = await prisma.category.findFirst({
      where: { id: currentId, teacherId },
      select: { id: true, parentId: true },
    })
    if (!parent) throw new CategoryError('INVALID_PARENT', 'Kategori induk tidak ditemukan')
    currentId = parent.parentId
  }
}

export async function listTeacherCategories(teacherId: string, query: CategoryQuery = {}) {
  const categories = await prisma.category.findMany({
    where: {
      teacherId,
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' as const } } : {}),
    },
    orderBy: { name: 'asc' },
    select: categorySelect,
  })

  return categories.map(serializeCategory)
}

export async function createTeacherCategory(teacherId: string, name: string, parentId: string | null = null) {
  if (parentId) await assertValidParent(teacherId, null, parentId)

  try {
    const category = await prisma.category.create({
      data: { teacherId, name, parentId },
      select: categorySelect,
    })

    return serializeCategory(category)
  }
  catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      throw new CategoryError('DUPLICATE', 'Kategori dengan nama tersebut sudah ada')
    }
    throw error
  }
}

export async function renameTeacherCategory(teacherId: string, id: string, name: string, parentId?: string | null) {
  const existing = await prisma.category.findFirst({
    where: { id, teacherId },
    select: { id: true, parentId: true },
  })
  if (!existing) throw new CategoryError('NOT_FOUND', 'Kategori tidak ditemukan')

  const nextParentId = parentId === undefined ? existing.parentId : parentId
  if (nextParentId) await assertValidParent(teacherId, id, nextParentId)

  try {
    const category = await prisma.category.update({
      where: { id },
      data: { name, parentId: nextParentId },
      select: categorySelect,
    })

    return serializeCategory(category)
  }
  catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      throw new CategoryError('DUPLICATE', 'Kategori dengan nama tersebut sudah ada')
    }
    throw error
  }
}

export async function deleteTeacherCategory(teacherId: string, id: string) {
  return prisma.$transaction(async (transaction) => {
    const category = await transaction.category.findFirst({
      where: { id, teacherId },
      select: { id: true },
    })
    if (!category) throw new CategoryError('NOT_FOUND', 'Kategori tidak ditemukan')

    const childCount = await transaction.category.count({ where: { parentId: id } })
    if (childCount > 0) {
      throw new CategoryError('HAS_CHILDREN', 'Kategori tidak dapat dihapus karena masih memiliki subkategori')
    }

    const activeQuestionCount = await transaction.question.count({
      where: { categoryId: id, deletedAt: null },
    })
    if (activeQuestionCount > 0) {
      throw new CategoryError('HAS_QUESTIONS', 'Kategori tidak dapat dihapus karena masih memiliki soal aktif')
    }

    await transaction.question.updateMany({
      where: { categoryId: id, deletedAt: { not: null } },
      data: { categoryId: null },
    })
    await transaction.category.delete({ where: { id } })
  })
}
