export const EXAM_SNAPSHOT_VERSION = 1 as const

type SnapshotQuestionType = 'SINGLE' | 'MULTIPLE' | 'MATCHING' | 'TRUE_FALSE'

export type ExamSnapshotOption = {
  id: string
  text: string
  isCorrect: boolean
  side: string | null
  matchKey: string | null
}

export type ExamSnapshotQuestion = {
  id: string
  type: SnapshotQuestionType
  body: string
  bodyText: string
  explanation: string | null
  points: number
  options: ExamSnapshotOption[]
}

export type ExamSnapshot = {
  version: typeof EXAM_SNAPSHOT_VERSION
  questions: ExamSnapshotQuestion[]
}

export type ClientSnapshotOption = {
  id: string
  text: string
  side?: string | null
}

export type ClientSnapshotQuestion = {
  id: string
  type: SnapshotQuestionType
  body: string
  options?: ClientSnapshotOption[]
}

export type ClientExamSnapshot = {
  version: typeof EXAM_SNAPSHOT_VERSION
  questions: ClientSnapshotQuestion[]
}

export type SnapshotExamInput = {
  shuffleQuestions: boolean
  shuffleOptions: boolean
  questions: Array<{
    questionId: string
    order: number
    question: {
      id: string
      type: SnapshotQuestionType
      body: string
      bodyText: string
      explanation: string | null
      points: number | string | { toNumber(): number }
      options: Array<{
        id: string
        text: string
        isCorrect: boolean
        side: string | null
        matchKey: string | null
        sortOrder?: number
      }>
    }
  }>
}

type RandomSource = () => number

function shuffled<T>(items: readonly T[], random: RandomSource): T[] {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1))
    const current = result[index]!
    result[index] = result[swapIndex]!
    result[swapIndex] = current
  }
  return result
}

function orderedOptions(type: SnapshotQuestionType, options: ExamSnapshotOption[], shuffle: boolean, random: RandomSource) {
  if (!shuffle) return [...options]

  // Matching questions keep left-side items in their question order and randomise
  // only the right-side choices shown to the student. Every other question type
  // has no sides, so the complete option list is shuffled.
  if (type !== 'MATCHING') return shuffled(options, random)
  const left = options.filter(option => option.side !== 'RIGHT')
  const right = options.filter(option => option.side === 'RIGHT')
  return [...left, ...shuffled(right, random)]
}

export function buildExamSnapshot(exam: SnapshotExamInput, random: RandomSource = Math.random): ExamSnapshot {
  const orderedQuestions = [...exam.questions].sort((a, b) => a.order - b.order)
  const questions = orderedQuestions.map(({ question }) => ({
    id: question.id,
    type: question.type,
    body: question.body,
    bodyText: question.bodyText,
    explanation: question.explanation,
    points: question.type === 'TRUE_FALSE' || question.type === 'MATCHING'
      ? 1
      : typeof question.points === 'object' ? question.points.toNumber() : Number(question.points),
    options: orderedOptions(question.type, question.options, exam.shuffleOptions, random).map(option => ({
      id: option.id,
      text: option.text,
      isCorrect: option.isCorrect,
      side: option.side,
      matchKey: option.matchKey,
    })),
  }))

  return {
    version: EXAM_SNAPSHOT_VERSION,
    questions: exam.shuffleQuestions ? shuffled(questions, random) : questions,
  }
}

export function toClientExamSnapshot(snapshot: ExamSnapshot): ClientExamSnapshot {
  return {
    version: snapshot.version,
    questions: snapshot.questions.map(question => ({
      id: question.id,
      type: question.type,
      body: question.body,
      options: question.options.map(option => ({
        id: option.id,
        text: option.text,
        ...(question.type === 'MATCHING' ? { side: option.side } : {}),
      })),
    })),
  }
}
