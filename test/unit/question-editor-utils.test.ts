import { describe, expect, it } from 'vitest'

import {
  createEmptyQuestion,
  isEditableQuestionType,
  questionToForm,
  switchQuestionType,
  validateQuestionForm,
} from '../../app/components/teacher/questions/question-editor-utils'

describe('teacher question editor utilities', () => {
  it('only treats supported question types as editable', () => {
    expect(isEditableQuestionType('SINGLE')).toBe(true)
    expect(isEditableQuestionType('MULTIPLE')).toBe(true)
    expect(isEditableQuestionType('TRUE_FALSE')).toBe(false)
    expect(questionToForm({ id: 'question-1', categoryId: 'category-1', type: 'MATCHING', body: '<p>Pasangkan</p>', explanation: null, options: [] })).toBeNull()
  })

  it('creates a single-answer question with one selected option', () => {
    const form = createEmptyQuestion('SINGLE', 'ckz5h0p8x0000s0m4b3q7r2k1')

    expect(form.options).toHaveLength(2)
    expect(form.options.filter(option => option.isCorrect)).toHaveLength(1)
  })

  it('keeps compatible option data while switching types', () => {
    const form = createEmptyQuestion('SINGLE')
    form.body = '<p>Berapa hasil 1 + 1?</p>'
    form.options[0]!.text = '<p>2</p>'
    form.options[1]!.text = '<p>3</p>'

    const multiple = switchQuestionType(form, 'MULTIPLE')

    expect(multiple.body).toBe(form.body)
    expect(multiple.options.map(option => option.text)).toEqual(['<p>2</p>', '<p>3</p>'])
    expect(multiple.options.map(option => option.isCorrect)).toEqual([true, false])
  })

  it('resets multiple correct answers to one when switching to single', () => {
    const form = createEmptyQuestion('MULTIPLE')
    form.options[0]!.isCorrect = true
    form.options[1]!.isCorrect = true

    const single = switchQuestionType(form, 'SINGLE')

    expect(single.options.filter(option => option.isCorrect)).toHaveLength(1)
    expect(single.options[0]!.isCorrect).toBe(true)
  })

  it('rejects empty rich text after tags are stripped', () => {
    const form = createEmptyQuestion('SINGLE', 'ckz5h0p8x0000s0m4b3q7r2k1')
    form.body = '<p><br></p>'
    form.options[0]!.text = '<p>Benar</p>'
    form.options[1]!.text = '<p>Salah</p>'

    const result = validateQuestionForm(form)

    expect(result.success).toBe(false)
    if (!result.success) expect(result.errors.body).toBe('Isi soal wajib diisi')
  })
})
