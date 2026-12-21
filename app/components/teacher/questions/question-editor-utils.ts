import { createQuestionSchema, sanitizeQuestion, toPlainText } from '#shared/question-validation'

export type EditableQuestionType = 'SINGLE' | 'MULTIPLE' | 'MATCHING' | 'TRUE_FALSE'

export type QuestionOptionInput = {
  text: string
  isCorrect: boolean
  side?: 'LEFT' | 'RIGHT'
  matchKey?: string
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
  options: Array<{ id: string, text: string, isCorrect: boolean, side?: string | null, matchKey?: string | null }>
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
  return type === 'SINGLE' || type === 'MULTIPLE' || type === 'MATCHING' || type === 'TRUE_FALSE'
}

export function questionTypeLabel(type: EditableQuestionType) {
  if (type === 'MULTIPLE') return 'Pilihan ganda complex'
  if (type === 'MATCHING') return 'Mencocokkan'
  if (type === 'TRUE_FALSE') return 'Benar atau Salah'
  return 'Pilihan ganda'
}

export function optionLabel(index: number) {
  let value = index + 1
  let label = ''
  while (value > 0) {
    const remainder = (value - 1) % 26
    label = String.fromCharCode(65 + remainder) + label
    value = Math.floor((value - 1) / 26)
  }
  return label
}

export function questionEditorTitle(categoryPath: string[]) {
  const path = categoryPath.filter(Boolean).join(' - ')
  return path ? `Buat soal di ${path}` : 'Buat soal'
}

export function questionEditTitle(categoryPath: string[]) {
  const path = categoryPath.filter(Boolean).join(' - ')
  return path ? `Ubah soal di ${path}` : 'Ubah soal'
}

export function optionEditorTitle(type: EditableQuestionType, index: number, side?: 'LEFT' | 'RIGHT') {
  const position = index + 1
  if (type === 'TRUE_FALSE') return `Edit pernyataan ${position}`
  if (type === 'MATCHING' && side) return `Edit ${side === 'LEFT' ? 'kiri' : 'kanan'} ${Math.ceil(position / 2)}`
  return `Edit opsi ${position}`
}

export function createEmptyQuestion(type: EditableQuestionType = 'SINGLE', categoryId = ''): QuestionForm {
  const options = type === 'MATCHING'
    ? Array.from({ length: DEFAULT_OPTION_COUNT }, (_, index) => [
        { text: '', isCorrect: false, side: 'LEFT' as const, matchKey: String(index + 1) },
        { text: '', isCorrect: false, side: 'RIGHT' as const, matchKey: String(index + 1) },
      ]).flat()
    : Array.from({ length: type === 'TRUE_FALSE' ? 2 : DEFAULT_OPTION_COUNT }, (_, index) => ({
        text: '',
        isCorrect: type === 'SINGLE' && index === 0,
      }))

  return { categoryId, type, body: '', explanation: '', options }
}

export function questionToForm(question: SavedQuestion): QuestionForm | null {
  if (!isEditableQuestionType(question.type)) return null
  const type = question.type
  return {
    categoryId: question.categoryId,
    type,
    body: question.body,
    explanation: question.explanation ?? '',
    options: question.options.map(option => ({
      text: option.text,
      isCorrect: option.isCorrect,
      ...(type === 'MATCHING' && option.side && option.matchKey
        ? { side: option.side as 'LEFT' | 'RIGHT', matchKey: option.matchKey }
        : {}),
    })),
  }
}

export function switchQuestionType(form: QuestionForm, type: EditableQuestionType): QuestionForm {
  if (form.type === type) return form
  if (type === 'MATCHING') return { ...form, type, options: createEmptyQuestion('MATCHING').options }

  const options = form.options.map((option, index) => ({
    text: option.text,
    isCorrect: type === 'SINGLE' ? index === form.options.findIndex(candidate => candidate.isCorrect) : option.isCorrect,
  }))

  if (type === 'SINGLE' && !options.some(option => option.isCorrect) && options[0]) options[0].isCorrect = true
  return { ...form, type, options }
}

export function validateQuestionForm(form: QuestionForm) {
  const input = form.type === 'MATCHING'
    ? form
    : { ...form, options: form.options.map(({ text, isCorrect }) => ({ text, isCorrect })) }
  const mediaPublicUrlPrefix = getEditorMediaPublicUrlPrefix()
  const result = createQuestionSchema(mediaPublicUrlPrefix ? { mediaPublicUrlPrefix } : {}).safeParse(input)
  if (result.success) {
    const sanitized = sanitizeQuestion(result.data, mediaPublicUrlPrefix ? { mediaPublicUrlPrefix } : {})
    return {
      success: true as const,
      data: {
        categoryId: sanitized.categoryId,
        type: form.type,
        body: sanitized.body,
        explanation: sanitized.explanation ?? '',
        options: sanitized.options.map(option => ({
          text: option.text,
          isCorrect: option.isCorrect ?? false,
          ...('side' in option ? { side: option.side, matchKey: option.matchKey } : {}),
        })),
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

function getEditorMediaPublicUrlPrefix() {
  try {
    const config = useRuntimeConfig()
    const prefix = config.public?.mediaPublicUrlPrefix
    return typeof prefix === 'string' && prefix.length > 0 ? prefix : undefined
  }
  catch {
    // Unit tests run outside Nuxt's runtime context.
    return undefined
  }
}

export function emptyFieldErrors(): QuestionFieldErrors {
  return { option: {} }
}
