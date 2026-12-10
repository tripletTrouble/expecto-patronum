import { randomBytes } from 'node:crypto'
import { z } from 'zod'

const EXAM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const EXAM_CODE_LENGTH = 8
const examCodeSchema = z.string().trim().toUpperCase().length(EXAM_CODE_LENGTH).regex(new RegExp(`^[${EXAM_CODE_ALPHABET}]+$`))

/** Eight uppercase characters keep public exam codes short and phone-friendly; ambiguous characters are excluded. */
export function generateExamCode(randomSource: (size: number) => Buffer = randomBytes): string {
  const bytes = randomSource(EXAM_CODE_LENGTH)
  return Array.from(bytes, byte => EXAM_CODE_ALPHABET[byte % EXAM_CODE_ALPHABET.length]).join('')
}

export function normalizeExamCode(value: string): string {
  return examCodeSchema.parse(value)
}
