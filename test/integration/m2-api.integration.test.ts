import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import sharp from 'sharp'
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'

import { prisma } from '../../server/utils/prisma'

const {
  getHeader,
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
    vi.stubGlobal('defineEventHandler', (handler: unknown) => handler)
    vi.stubGlobal('createError', (error: unknown) => error)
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

  it('updates sanitized derived fields, isolates ownership, and hides a soft-deleted question through the API', async () => {
    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readBody.mockResolvedValue({ name: 'Soal Integrasi' })
    const createCategory = (await import('../../server/api/teacher/categories/index.post')).default
    const category = await createCategory({} as never) as { id: string }
    createdIds.category.push(category.id)

    const input = {
      categoryId: category.id,
      type: 'SINGLE',
      body: '<p>Soal awal</p>',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    }
    readQuestionBody.mockResolvedValue(input)
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    const question = await createQuestion({} as never) as { id: string, bodyText: string, points: number }
    createdIds.question.push(question.id)
    expect(question.bodyText).toBe('Soal awal')
    expect(question.points).toBe(1)

    getRouterParam.mockReturnValue(question.id)
    requireRole.mockResolvedValue({ id: teacherTwo.id, role: 'TEACHER', status: 'APPROVED' })
    const getQuestion = (await import('../../server/api/teacher/questions/[id].get')).default
    await expect(getQuestion({} as never)).rejects.toMatchObject({ statusCode: 404 })

    requireRole.mockResolvedValue({ id: teacherOne.id, role: 'TEACHER', status: 'APPROVED' })
    readQuestionBody.mockResolvedValue({
      ...input,
      type: 'MULTIPLE',
      body: '<p onclick="alert(1)">Soal <strong>baru</strong></p><iframe src="https://evil.test"></iframe>',
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }],
    })
    const updateQuestion = (await import('../../server/api/teacher/questions/[id].patch')).default
    const updated = await updateQuestion({} as never) as { body: string, bodyText: string, points: number }
    expect(updated.body).toBe('<p>Soal <strong>baru</strong></p>')
    expect(updated.bodyText).toBe('Soal baru')
    expect(updated.points).toBe(2)

    const deleteQuestion = (await import('../../server/api/teacher/questions/[id].delete')).default
    await expect(deleteQuestion({} as never)).resolves.toEqual({ success: true })
    await expect(getQuestion({} as never)).rejects.toMatchObject({ statusCode: 404 })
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
      options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }],
    }
    readQuestionBody.mockResolvedValue(questionInput)
    const createQuestion = (await import('../../server/api/teacher/questions/index.post')).default
    const question = await createQuestion({} as never) as { id: string }
    createdIds.question.push(question.id)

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
