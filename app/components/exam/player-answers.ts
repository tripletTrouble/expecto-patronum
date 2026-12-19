import type { QuestionAnswer } from './question-player'

export function normalizeSingleAnswer(answer: QuestionAnswer, validIds: readonly string[]) {
  if (!Array.isArray(answer)) return null
  const id = answer.find(value => typeof value === 'string' && validIds.includes(value))
  return id ?? null
}

export function normalizeMultipleAnswer(answer: QuestionAnswer, validIds: readonly string[]) {
  if (!Array.isArray(answer)) return []
  const validIdSet = new Set(validIds)
  return answer.filter((id, index): id is string => typeof id === 'string' && validIdSet.has(id) && answer.indexOf(id) === index)
}

export type TrueFalseAnswer = Record<string, boolean>

export function normalizeTrueFalseAnswer(answer: QuestionAnswer, validIds: readonly string[]): TrueFalseAnswer {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return {}
  const validIdSet = new Set(validIds)
  return Object.fromEntries(Object.entries(answer).filter(([id, value]) => validIdSet.has(id) && typeof value === 'boolean'))
}
