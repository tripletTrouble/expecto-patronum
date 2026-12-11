import { z } from 'zod'

import { normalizeExamCode } from './exam-code'
import { prisma } from './prisma'

export const publicExamCodeSchema = z.object({ code: z.string() }).strict()

export type PublicExamInfo = {
  title: string
  description: string | null
  duration: number
  questionCount: number
  access: 'ACCOUNT_ONLY' | 'GUEST_ONLY' | 'BOTH'
}

export async function getPublicExamInfo(code: string): Promise<PublicExamInfo | null> {
  let normalizedCode: string
  try {
    normalizedCode = normalizeExamCode(code)
  }
  catch {
    return null
  }

  const exam = await prisma.exam.findFirst({
    where: { code: normalizedCode, status: 'PUBLISHED' },
    select: {
      title: true,
      description: true,
      durationMin: true,
      access: true,
      _count: { select: { questions: true } },
    },
  })

  if (!exam) return null
  return {
    title: exam.title,
    description: exam.description,
    duration: exam.durationMin,
    questionCount: exam._count.questions,
    access: exam.access,
  }
}
