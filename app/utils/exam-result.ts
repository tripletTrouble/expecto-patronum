export type ExamResultValues = {
  score: number | null
  maxScore: number | null
  percentage: number | null
}

export function formatExamResult(result: ExamResultValues) {
  const score = result.percentage === null || result.percentage === undefined
    ? 0
    : Math.round(result.percentage * 100) / 100

  return {
    score: String(score),
    correctAnswers: `${result.score ?? 0} dari ${result.maxScore ?? 0}`,
  }
}

export function formatExamAttemptLabel(result: ExamResultValues) {
  if (result.score === null || result.maxScore === null) return 'Belum dinilai'
  const display = formatExamResult(result)
  return `${display.score} (Jawaban benar: ${display.correctAnswers})`
}
