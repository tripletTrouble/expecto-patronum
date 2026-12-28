import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import sharp from 'sharp'
import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { prisma } from '../../server/utils/prisma'

const {
  getHeader,
  getQuery,
  getRouterParam,
  readBody,
  readMultipartFormData,
  requireRole,
  readQuestionBody,
  setHeader,
  sendRedirect,
  enforceRateLimit,
} = vi.hoisted(() => ({
  getHeader: vi.fn(),
  getQuery: vi.fn(),
  getRouterParam: vi.fn(),
  readBody: vi.fn(),
  readMultipartFormData: vi.fn(),
  requireRole: vi.fn(),
  readQuestionBody: vi.fn(),
  setHeader: vi.fn(),
  sendRedirect: vi.fn(),
  enforceRateLimit: vi.fn(),
}))

vi.mock('h3', () => ({
  getHeader,
  getQuery,
  getRouterParam,
  readBody,
  readMultipartFormData,
  setHeader,
  sendRedirect,
}))
vi.mock('../../server/utils/require-role', () => ({ requireRole }))
vi.mock('../../server/utils/question-request', () => ({ readQuestionBody }))
vi.mock('../../server/utils/rate-limit', () => ({
  enforceRateLimit,
  RateLimitExceededError: class extends Error {},
  RateLimitUnavailableError: class extends Error {},
}))

const enabled = process.env.M2_INTEGRATION === '1' && Boolean(process.env.DATABASE_URL)
describe.skipIf(!enabled)('M2 API integration', () => {
  const teacherOne = { id: '', email: `m2-${randomUUID()}@example.test` }
  const teacherTwo = { id: '', email: `m2-${randomUUID()}@example.test` }
  const createdIds: { user: string[], category: string[], question: string[], media: string[] } = { user: [], category: [], question: [], media: [] }
  let mediaDirectory = ''

  beforeAll(async () => {
    const users = await Promise.all([teacherOne, teacherTwo].map(async teacher => prisma.user.create({
      data: {
        name: 'M2 integration teacher',
        email: teacher.email,
        passwordHash: 'integration-only',
        role: 'TEACHER',
        status: 'APPROVED',
      },
      select: { id: true, email: true },
    })))
    teacherOne.id = users[0].id
    teacherTwo.id = users[1].id
    createdIds.user.push(...users.map(user => user.id))
    mediaDirectory = await mkdtemp(join(tmpdir(), 'expecto-m2-media-'))
    vi.stubEnv('STORAGE_DRIVER', 'local')
    vi.stubEnv('MEDIA_DIRECTORY', mediaDirectory)
    vi.stubEnv('MEDIA_PUBLIC_URL_PREFIX', '/api/media/')
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
    vi.stubGlobal('getRouterParam', getRouterParam)
    enforceRateLimit.mockResolvedValue(undefined)
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('STORAGE_DRIVER', 'local')
    vi.stubEnv('MEDIA_DIRECTORY', mediaDirectory)
    vi.stubEnv('MEDIA_PUBLIC_URL_PREFIX', '/api/media/')
    getQuery.mockReturnValue({})
    enforceRateLimit.mockResolvedValue(undefined)
  })

  afterAll(async () => {
    await prisma.media.deleteMany({ where: { id: { in: createdIds.media } } })
    await prisma.question.deleteMany({ where: { id: { in: createdIds.question } } })
    await prisma.category.deleteMany({ where: { id: { in: createdIds.category } } })
    await prisma.user.deleteMany({ where: { id: { in: createdIds.user } } })
    if (mediaDirectory) await rm(mediaDirectory, { recursive: true, force: true })
  })

  it('isolates category names by teacher and rejects same-teacher duplicates through the API', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Kategori Integrasi' })
    const createHandler = (await import('../../server/api/teacher/categories/index.post')).default
    const first = await createHandler({} as never) as { id: string }
    createdIds.category.push(first.id)

    await expect(createHandler({} as never)).rejects.toMatchObject({ statusCode: 409 })

    requireRole.mockResolvedValue({ id: teacherTwo.id, role: 'TEACHER', status: 'APPROVED' })
    const second = await createHandler({} as never) as { id: string }
    createdIds.category.push(second.id)
    expect(second.id).not.toBe(first.id)
  })

  it('creates and lists a nested category through the API', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    readBody.mockResolvedValue({ name: 'Matematika Nested' })
    const root = await createCategory({} as never) as { id: string, parentId: string | null }
    createdIds.category.push(root.id)
    expect(root.parentId).toBeNull()

    readBody.mockResolvedValue({ name: 'Aljabar Nested', parentId: root.id })
    const child = await createCategory({} as never) as { id: string, parentId: string | null }
    createdIds.category.push(child.id)
    expect(child.parentId).toBe(root.id)

    const listCategory = (await import('../../server/api/teacher/categories/index.get')).default
    const result = await listCategory({} as never) as { data: Array<{ id: string, parentId: string | null }> }
    expect(result.data).toContainEqual(expect.objectContaining({ id: child.id, parentId: root.id }))

    getRouterParam.mockReturnValue(child.id)
    const deleteCategory = (await import('../../server/api/teacher/categories/[id].delete')).default
    await deleteCategory({} as never)
    createdIds.category.splice(createdIds.category.indexOf(child.id), 1)
    getRouterParam.mockReturnValue(root.id)
    await deleteCategory({} as never)
    createdIds.category.splice(createdIds.category.indexOf(root.id), 1)
  })

  it('updates sanitized derived fields, isolates ownership, and hides a soft-deleted question through the API', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Soal Integrasi' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    const category = await createCategory({} as never) as { id: string }
    createdIds.category.push(category.id)

    const input = {
      categoryId: category.id,
      type: 'SINGLE',
      body: '<p>Soal awal</p><script>alert(1)</script>',
      options: [{ text: '<strong>A</strong><script>alert(1)</script>', isCorrect: true }, { text: 'B', isCorrect: false }],
    }
    readQuestionBody.mockResolvedValue(input)
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    const question = await createQuestion({} as never) as { id: string, body: string, bodyText: string, points: number, options: Array<{ text: string }> }
    createdIds.question.push(question.id)
    expect(question.body).toBe('<p>Soal awal</p>')
    expect(question.bodyText).toBe('Soal awal')
    expect(question.points).toBe(1)
    expect(question.options[0].text).toBe('<strong>A</strong>')

    getRouterParam.mockReturnValue(question.id)
    requireRole.mockResolvedValue({ id: teacherTwo.id, role: 'TEACHER', status: 'APPROVED' })
    const getQuestion = (await import('../../server/api/teacher/questions/[id].get')).default
    await expect(getQuestion({} as never)).rejects.toMatchObject({ statusCode: 404 })

    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readQuestionBody.mockResolvedValue({
      ...input,
      type: 'MULTIPLE',
      body: '<p onclick="alert(1)">Soal <strong>baru</strong></p><iframe src="https://evil.test"></iframe>',
      options: [{ text: '<em>A</em><script>alert(1)</script>', isCorrect: true }, { text: 'B', isCorrect: true }],
    })
    const updateQuestion = (await import('../../server/api/teacher/questions/[id].patch')).default
    const updated = await updateQuestion({} as never) as { body: string, bodyText: string, points: number, options: Array<{ text: string }> }
    expect(updated.body).toBe('<p>Soal <strong>baru</strong></p>')
    expect(updated.bodyText).toBe('Soal baru')
    expect(updated.points).toBe(1)
    expect(updated.options[0].text).toBe('<em>A</em>')

    const deleteQuestion = (await import('../../server/api/teacher/questions/[id].delete')).default
    await expect(deleteQuestion({} as never)).resolves.toEqual({ success: true })
    await expect(getQuestion({} as never)).rejects.toMatchObject({ statusCode: 404 })
  })

  it('enforces category ownership and lifecycle rules through the API', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Lifecycle Integrasi' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    const category = await createCategory({} as never) as { id: string }
    createdIds.category.push(category.id)

    getRouterParam.mockReturnValue(category.id)
    requireRole.mockResolvedValue({ id: teacherTwo.id, role: 'TEACHER', status: 'APPROVED' })
    const renameCategory = (await import('../../server/api/teacher/categories/[id].patch')).default
    const deleteCategory = (await import('../../server/api/teacher/categories/[id].delete')).default
    const listCategory = (await import('../../server/api/teacher/categories/index.get')).default
    const otherTeacherCategories = await listCategory({} as never) as { data: Array<{ id: string }> }
    expect(otherTeacherCategories.data.some(item => item.id === category.id)).toBe(false)
    await expect(renameCategory({} as never)).rejects.toMatchObject({ statusCode: 404 })
    await expect(deleteCategory({} as never)).rejects.toMatchObject({ statusCode: 404 })

    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readQuestionBody.mockResolvedValue({
      categoryId: category.id,
      type: 'SINGLE',
      body: '<p>Aktif</p>',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    })
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    const question = await createQuestion({} as never) as { id: string }
    createdIds.question.push(question.id)

    await expect(deleteCategory({} as never)).rejects.toMatchObject({ statusCode: 409 })
    getRouterParam.mockReturnValue(question.id)
    const deleteQuestion = (await import('../../server/api/teacher/questions/[id].delete')).default
    await deleteQuestion({} as never)
    getRouterParam.mockReturnValue(category.id)
    await expect(deleteCategory({} as never)).resolves.toEqual({ success: true })
    const detached = await prisma.question.findUnique({ where: { id: question.id }, select: { categoryId: true, deletedAt: true } })
    expect(detached).toMatchObject({ categoryId: null, deletedAt: expect.any(Date) })
  })

  it('rejects unauthorized access on every protected M2 endpoint', async () => {
    requireRole.mockRejectedValue({ statusCode: 403 })
    const handlers = [
      (await import('../../server/api/teacher/categories/index.get')).default,
      (await import('../../server/api/teacher/categories/index.post')).default,
      (await import('../../server/api/teacher/categories/[id].patch')).default,
      (await import('../../server/api/teacher/categories/[id].delete')).default,
      (await import('../../server/api/teacher/questions/index.get')).default,
      (await import('../../server/api/teacher/questions/index.post')).default,
      (await import('../../server/api/teacher/questions/[id].get')).default,
      (await import('../../server/api/teacher/questions/[id].patch')).default,
      (await import('../../server/api/teacher/questions/[id].delete')).default,
      (await import('../../server/api/teacher/media.post')).default,
    ]
    for (const handler of handlers) await expect(handler({} as never)).rejects.toMatchObject({ statusCode: 403 })
    expect(requireRole).toHaveBeenCalledTimes(handlers.length)
    for (const call of requireRole.mock.calls) expect(call[1]).toEqual(['TEACHER'])
  })

  it('rejects foreign media references through question POST and PATCH', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Foreign Media Integrasi' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    const category = await createCategory({} as never) as { id: string }
    createdIds.category.push(category.id)
    const body = {
      categoryId: category.id,
      type: 'SINGLE',
      body: '<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="foreign">',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    }
    readQuestionBody.mockResolvedValue(body)
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    await expect(createQuestion({} as never)).rejects.toMatchObject({ statusCode: 400 })

    readQuestionBody.mockResolvedValue({
      categoryId: category.id,
      type: 'SINGLE',
      body: '<p>Valid</p>',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    })
    const validQuestion = await createQuestion({} as never) as { id: string }
    createdIds.question.push(validQuestion.id)
    getRouterParam.mockReturnValue(validQuestion.id)
    readQuestionBody.mockResolvedValue({
      ...body,
      categoryId: category.id,
    })
    const updateQuestion = (await import('../../server/api/teacher/questions/[id].patch')).default
    await expect(updateQuestion({} as never)).rejects.toMatchObject({ statusCode: 400 })
  })

  it('rejects fake images and preserves uploaded media through question edits and deletion', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, email: teacherOne.email, role: 'TEACHER', status: 'APPROVED' })
    getHeader.mockReturnValue('0')
    readMultipartFormData.mockResolvedValue([{
      name: 'file', filename: 'fake.png', type: 'image/png', data: Buffer.from('not an image'),
    }])
    const upload = (await import('../../server/api/teacher/media.post')).default
    await expect(upload({} as never)).rejects.toMatchObject({ statusCode: 400 })

    readMultipartFormData.mockResolvedValue([{
      name: 'file', filename: 'image.png', type: 'image/png',
      data: await sharp({ create: { width: 16, height: 16, channels: 3, background: 'red' } }).png().toBuffer(),
    }])
    const result = await upload({} as never) as { id: string, storageKey: string }
    createdIds.media.push(result.id)
    expect(result.storageKey).toMatch(/^[A-Za-z0-9_-]{32}\.webp$/)

    readBody.mockResolvedValue({ name: 'Media Integration' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    const category = await createCategory({} as never) as { id: string }
    createdIds.category.push(category.id)

    const imageUrl = `/api/media/${result.storageKey}`
    const questionInput = {
      categoryId: category.id,
      type: 'SINGLE',
      body: `<img src="${imageUrl}" alt="gambar">`,
      options: [{ text: `<img src="${imageUrl}" alt="opsi">`, isCorrect: true }, { text: 'B', isCorrect: false }],
    }
    readQuestionBody.mockResolvedValue(questionInput)
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    const question = await createQuestion({} as never) as { id: string, options: Array<{ text: string }> }
    createdIds.question.push(question.id)
    expect(question.options[0]?.text).toContain(imageUrl)

    readQuestionBody.mockResolvedValue({ ...questionInput, explanation: 'Tetap tersimpan' })
    getRouterParam.mockReturnValue(question.id)
    const updateQuestion = (await import('../../server/api/teacher/questions/[id].patch')).default
    await updateQuestion({} as never)

    const deleteQuestion = (await import('../../server/api/teacher/questions/[id].delete')).default
    await deleteQuestion({} as never)

    getRouterParam.mockReturnValue(result.storageKey)
    const display = (await import('../../server/api/media/[key].get')).default
    await expect(display({} as never)).resolves.toBeInstanceOf(Buffer)
    expect(setHeader).toHaveBeenCalledWith(expect.anything(), 'Content-Type', 'image/webp')
  })
})
