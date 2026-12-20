type QuestionPointInput = {
  type: string
  options: readonly { isCorrect?: boolean, side?: string | null }[]
}

export function computeQuestionPoints(input: QuestionPointInput) {
  if (input.type === 'SINGLE') return 1
  if (input.type === 'MULTIPLE') return input.options.filter(option => option.isCorrect).length
  if (input.type === 'TRUE_FALSE' || input.type === 'MATCHING') return 1
  return 0
}
