import type { QuestionAnswer } from './question-player'

export function normalizeSingleAnswer(answer: QuestionAnswer, validIds: readonly string[]) {
  if (!Array.isArray(answer)) return null
  const id = answer.find(value => typeof value === 'string' && validIds.includes(value))
  return id ?? null
}

export function selectSingleAnswer(id: string, validIds: readonly string[]) {
  return validIds.includes(id) ? [id] : []
}

export function normalizeMultipleAnswer(answer: QuestionAnswer, validIds: readonly string[]) {
  if (!Array.isArray(answer)) return []
  const validIdSet = new Set(validIds)
  return answer.filter((id, index): id is string => typeof id === 'string' && validIdSet.has(id) && answer.indexOf(id) === index)
}

export function toggleMultipleAnswer(answer: readonly string[], id: string, validIds: readonly string[]) {
  const current = normalizeMultipleAnswer(answer, validIds)
  if (!validIds.includes(id)) return current
  return current.includes(id)
    ? current.filter(selectedId => selectedId !== id)
    : [...current, id]
}

export type TrueFalseAnswer = Record<string, boolean>

export function normalizeTrueFalseAnswer(answer: QuestionAnswer, validIds: readonly string[]): TrueFalseAnswer {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return {}
  const validIdSet = new Set(validIds)
  return Object.fromEntries(Object.entries(answer).filter(([id, value]) => validIdSet.has(id) && typeof value === 'boolean'))
}

export function setTrueFalseAnswer(answer: TrueFalseAnswer, statementId: string, value: boolean, validIds: readonly string[]) {
  if (!validIds.includes(statementId)) return { ...answer }
  return { ...answer, [statementId]: value }
}

export function clearTrueFalseAnswer(answer: TrueFalseAnswer, statementId: string) {
  return Object.fromEntries(Object.entries(answer).filter(([id]) => id !== statementId))
}
