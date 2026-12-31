import { toPlainText } from '#shared/question-validation'

export function hasRenderableQuestionFieldContent(html: string) {
  return toPlainText(html).length > 0 || /<img\b[^>]*>/i.test(html)
}
