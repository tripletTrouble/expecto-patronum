import type { ExamSnapshot, ExamSnapshotOption, ExamSnapshotQuestion } from './exam-snapshot'

export type StoredAttemptAnswer = {
  questionId: string
  response: unknown
}

export type QuestionGrade = {
  questionId: string
  score: number
  maxScore: number
}

export type AttemptGrade = {
  questions: QuestionGrade[]
  score: number
  maxScore: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function hasUniqueIds(ids: string[]) {
  return new Set(ids).size === ids.length
}

function gradeSingle(question: ExamSnapshotQuestion, response: unknown) {
  if (!isStringArray(response) || !hasUniqueIds(response) || response.length !== 1) return 0
  const selectedId = response[0]!
  const selected = question.options.find(option => option.id === selectedId)
  return selected?.isCorrect ? question.points : 0
}

function gradeMultiple(question: ExamSnapshotQuestion, response: unknown) {
  if (!isStringArray(response) || !hasUniqueIds(response)) return 0
  const correctIds = question.options.filter(option => option.isCorrect).map(option => option.id)
  if (correctIds.length === 0 || response.length !== correctIds.length) return 0
  const selectedIds = new Set(response)
  return correctIds.every(id => selectedIds.has(id)) ? question.points : 0
}

function gradeTrueFalse(question: ExamSnapshotQuestion, response: unknown) {
  if (!isRecord(response)) return 0

  let score = 0
  for (const statement of question.options) {
    if (!Object.prototype.hasOwnProperty.call(response, statement.id)) continue
    if (response[statement.id] === statement.isCorrect) score++
  }
  return Math.min(score, question.points)
}

function isMatchingPair(value: unknown): value is { leftId: string, rightId: string } {
  return isRecord(value) && typeof value.leftId === 'string' && typeof value.rightId === 'string'
}

function optionMap(options: ExamSnapshotOption[], side: string) {
  return new Map(options.filter(option => option.side === side).map(option => [option.id, option]))
}

function gradeMatching(question: ExamSnapshotQuestion, response: unknown) {
  if (!Array.isArray(response)) return 0

  const leftById = optionMap(question.options, 'LEFT')
  const rightById = optionMap(question.options, 'RIGHT')
  const countedLeftIds = new Set<string>()
  let score = 0

  for (const pair of response) {
    if (!isMatchingPair(pair) || countedLeftIds.has(pair.leftId)) continue

    const left = leftById.get(pair.leftId)
    const right = rightById.get(pair.rightId)
    if (!left || !right) continue

    // A left item can only be counted once, even if the stored response repeats it.
    countedLeftIds.add(pair.leftId)
    if (left.matchKey !== null && left.matchKey === right.matchKey) score++
  }

  return Math.max(0, Math.min(score, question.points, leftById.size))
}

export function gradeQuestion(question: ExamSnapshotQuestion, response: unknown): number {
  switch (question.type) {
    case 'SINGLE': return gradeSingle(question, response)
    case 'MULTIPLE': return gradeMultiple(question, response)
    case 'TRUE_FALSE': return gradeTrueFalse(question, response)
    case 'MATCHING': return gradeMatching(question, response)
    default: return 0
  }
}

export function gradeAttempt(snapshot: ExamSnapshot, answers: readonly StoredAttemptAnswer[]): AttemptGrade {
  // The unique constraint prevents duplicate answers per attempt. If a caller still
  // provides duplicates, the last saved response wins, matching autosave semantics.
  const responseByQuestionId = new Map<string, unknown>()
  for (const answer of answers) {
    responseByQuestionId.set(answer.questionId, answer.response)
  }

  const questions = snapshot.questions.map((question) => {
    const score = gradeQuestion(question, responseByQuestionId.get(question.id))
    return { questionId: question.id, score, maxScore: question.points }
  })

  return {
    questions,
    score: questions.reduce((total, question) => total + question.score, 0),
    maxScore: questions.reduce((total, question) => total + question.maxScore, 0),
  }
}

export function toPercentage(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((score / maxScore) * 100)))
}
