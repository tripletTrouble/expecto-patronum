import { questionSchema, sanitizeQuestion, toPlainText } from '#shared/question-validation'

export type EditableQuestionType = 'SINGLE' | 'MULTIPLE' | 'TRUE_FALSE'

export type QuestionOptionInput = {
  text: string
  isCorrect: boolean
}

export type QuestionForm = {
  categoryId: string
  type: EditableQuestionType
  body: string
  explanation: string
  options: QuestionOptionInput[]
}

export type SavedQuestion = {
  id: string
  categoryId: string
  type: string
  body: string
  explanation: string | null
  options: Array<{ id: string, text: string, isCorrect: boolean }>
}

export type QuestionFieldErrors = {
  categoryId?: string
  type?: string
  body?: string
  explanation?: string
  options?: string
  option: Record<number, string>
}

export const DEFAULT_OPTION_COUNT = 2

export function isEditableQuestionType(type: string): type is EditableQuestionType {
  return type === 'SINGLE' || type === 'MULTIPLE' || type === 'TRUE_FALSE'
}

export function createEmptyQuestion(type: EditableQuestionType = 'SINGLE', categoryId = ''): QuestionForm {
  const optionCount = type === 'TRUE_FALSE' ? 2 : DEFAULT_OPTION_COUNT
  return {
    categoryId,
    type,
    body: '',
    explanation: '',
    options: Array.from({ length: optionCount }, (_, index) => ({
      text: '',
      isCorrect: type === 'SINGLE' ? index === 0 : false,
    })),
  }
}

export function questionToForm(question: SavedQuestion): QuestionForm | null {
  if (!isEditableQuestionType(question.type)) return null
  const type = question.type
  return {
    categoryId: question.categoryId,
    type,
    body: question.body,
    explanation: question.explanation ?? '',
    options: question.options.map(option => ({ text: option.text, isCorrect: option.isCorrect })),
  }
}

export function switchQuestionType(form: QuestionForm, type: EditableQuestionType): QuestionForm {
  if (form.type === type) return form

  const options = form.options.map((option, index) => ({
    ...option,
    isCorrect: type === 'SINGLE' ? index === form.options.findIndex(candidate => candidate.isCorrect) : option.isCorrect,
  }))

  if (type === 'SINGLE' && !options.some(option => option.isCorrect) && options[0]) {
    options[0].isCorrect = true
  }

  return { ...form, type, options }
}

export function validateQuestionForm(form: QuestionForm) {
  const result = questionSchema.safeParse(form)
  if (result.success) {
    const sanitized = sanitizeQuestion(result.data)
    return {
      success: true as const,
      data: {
        categoryId: sanitized.categoryId,
        type: form.type,
        body: sanitized.body,
        explanation: sanitized.explanation ?? '',
        options: sanitized.options.map(option => ({ text: option.text, isCorrect: option.isCorrect ?? false })),
      },
      errors: emptyFieldErrors(),
    }
  }

  const errors = emptyFieldErrors()
  for (const issue of result.error.issues) {
    const [field, index] = issue.path
    if (field === 'options' && typeof index === 'number') errors.option[index] ??= issue.message
    else if (field === 'options') errors.options ??= issue.message
    else if (field === 'categoryId' || field === 'type' || field === 'body' || field === 'explanation') errors[field] ??= issue.message
  }

  if (!errors.body && form.body && !toPlainText(form.body)) errors.body = 'Isi soal wajib diisi'
  return { success: false as const, errors }
}

export function emptyFieldErrors(): QuestionFieldErrors {
  return { option: {} }
}
