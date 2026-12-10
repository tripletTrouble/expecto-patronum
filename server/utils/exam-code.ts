import { randomBytes } from 'node:crypto'

const EXAM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const EXAM_CODE_LENGTH = 8

/** Exam codes are short, phone-friendly public identifiers; ambiguous characters are excluded. */
export function generateExamCode(randomSource: (size: number) => Buffer = randomBytes): string {
  const bytes = randomSource(EXAM_CODE_LENGTH)
  return Array.from(bytes, byte => EXAM_CODE_ALPHABET[byte % EXAM_CODE_ALPHABET.length]).join('')
}

export function normalizeExamCode(value: string): string {
  if (typeof value !== 'string') throw new Error('Invalid exam code')
  const normalized = value.trim().toUpperCase()
  if (normalized.length !== EXAM_CODE_LENGTH || [...normalized].some(character => !EXAM_CODE_ALPHABET.includes(character))) {
    throw new Error('Invalid exam code')
  }
  return normalized
}
