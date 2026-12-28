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
    expect(isEditableQuestionType('TRUE_FALSE')).toBe(true)
    expect(isEditableQuestionType('MATCHING')).toBe(true)
    expect(isEditableQuestionType('UNKNOWN')).toBe(false)
  })

  it('creates a matching question with two keyed pairs', () => {
    const form = createEmptyQuestion('MATCHING')

    expect(form.options).toEqual([
      { text: '', isCorrect: false, side: 'LEFT', matchKey: '1' },
      { text: '', isCorrect: false, side: 'RIGHT', matchKey: '1' },
      { text: '', isCorrect: false, side: 'LEFT', matchKey: '2' },
      { text: '', isCorrect: false, side: 'RIGHT', matchKey: '2' },
    ])
  })

  it('loads matching pairs with formatting and shared keys', () => {
    const form = questionToForm({
      id: 'question-1',
      categoryId: 'category-1',
      type: 'MATCHING',
      body: '<p>Pasangkan</p>',
      explanation: null,
      options: [
        { id: 'option-1', text: '<strong>Satu</strong>', isCorrect: false, side: 'LEFT', matchKey: 'alpha' },
        { id: 'option-2', text: '<em>One</em>', isCorrect: false, side: 'RIGHT', matchKey: 'alpha' },
      ],
    })

    expect(form?.options).toEqual([
      { text: '<strong>Satu</strong>', isCorrect: false, side: 'LEFT', matchKey: 'alpha' },
      { text: '<em>One</em>', isCorrect: false, side: 'RIGHT', matchKey: 'alpha' },
    ])
  })

  it('validates empty matching pair text inline through the shared schema', () => {
    const form = createEmptyQuestion('MATCHING', 'ckz5h0p8x0000s0m4b3q7r2k1')
    form.body = '<p>Pasangkan</p>'
    form.options[0]!.text = '<p>Kiri</p>'
    form.options[1]!.text = ''
    form.options[2]!.text = '<p>Kiri dua</p>'
    form.options[3]!.text = '<p>Kanan dua</p>'

    const result = validateQuestionForm(form)

    expect(result.success).toBe(false)
    if (!result.success) expect(result.errors.option[1]).toBe('Teks opsi wajib diisi')
  })

  it('creates a true/false question with two unselected statements', () => {
    const form = createEmptyQuestion('TRUE_FALSE')

    expect(form.options).toHaveLength(2)
    expect(form.options.every(option => option.isCorrect === false)).toBe(true)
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

  it('loads true/false statements without changing their values', () => {
    const form = questionToForm({
      id: 'question-1',
      categoryId: 'category-1',
      type: 'TRUE_FALSE',
      body: '<p>Nilai pernyataan</p>',
      explanation: null,
      options: [
        { id: 'option-1', text: '<p>A</p>', isCorrect: true },
        { id: 'option-2', text: '<p>B</p>', isCorrect: false },
      ],
    })

    expect(form?.options).toEqual([
      { text: '<p>A</p>', isCorrect: true },
      { text: '<p>B</p>', isCorrect: false },
    ])
  })

  it('rejects empty and duplicate true/false statements', () => {
    const form = createEmptyQuestion('TRUE_FALSE', 'ckz5h0p8x0000s0m4b3q7r2k1')
    form.body = '<p>Nilai pernyataan</p>'
    form.options[0]!.text = '<p>A</p>'
    form.options[1]!.text = '<p> a </p>'

    const duplicateResult = validateQuestionForm(form)
    expect(duplicateResult.success).toBe(false)
    if (!duplicateResult.success) expect(duplicateResult.errors.options).toBe('Pernyataan benar atau salah tidak boleh duplikat')

    form.options[1]!.text = ''
    const emptyResult = validateQuestionForm(form)
    expect(emptyResult.success).toBe(false)
    if (!emptyResult.success) expect(emptyResult.errors.option[1]).toBe('Teks opsi wajib diisi')
  })

  it('accepts distinct image-only true/false statements', () => {
    const form = createEmptyQuestion('TRUE_FALSE', 'ckz5h0p8x0000s0m4b3q7r2k1')
    form.body = '<p>Nilai gambar</p>'
    form.options[0]!.text = '<img src="/api/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp" alt="pertama">'
    form.options[1]!.text = '<img src="/api/media/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp" alt="kedua">'

    expect(validateQuestionForm(form).success).toBe(true)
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
