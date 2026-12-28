import { describe, expect, it } from 'vitest'

import {
  QUESTION_BODY_MAX_LENGTH,
  QUESTION_OPTION_MAX_LENGTH,
  createQuestionSchema,
  createSanitizer,
  questionSchema,
  sanitizeQuestion,
  sanitizer,
  toPlainText,
} from '../../shared/question-validation'

const categoryId = 'clxxxxxxxxxxxxxxxxxxxxxxxx'

function single(overrides: Record<string, unknown> = {}) {
  return {
    categoryId,
    type: 'SINGLE' as const,
    body: '<p>Pilih jawaban yang benar</p>',
    options: [
      { text: '<strong>A</strong>', isCorrect: true },
      { text: 'B', isCorrect: false },
    ],
    ...overrides,
  }
}

function matching(overrides: Record<string, unknown> = {}) {
  return {
    categoryId,
    type: 'MATCHING',
    body: '<p>Pasangkan</p>',
    options: [
      { text: 'Satu', side: 'LEFT', matchKey: '1' },
      { text: 'Dua', side: 'LEFT', matchKey: '2' },
      { text: 'One', side: 'RIGHT', matchKey: '1' },
      { text: 'Two', side: 'RIGHT', matchKey: '2' },
    ],
    ...overrides,
  }
}

describe('question schema', () => {
  it.each([
    ['SINGLE', single()],
    ['MULTIPLE', { ...single(), type: 'MULTIPLE', options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }] }],
    ['TRUE_FALSE', { ...single(), type: 'TRUE_FALSE', options: [{ text: 'Pernyataan 1', isCorrect: true }, { text: 'Pernyataan 2', isCorrect: false }] }],
    ['MATCHING', matching()],
  ])('accepts a valid %s question', (_, input) => {
    expect(questionSchema.safeParse(input).success).toBe(true)
  })

  it('accepts a formula as body content and includes its source in plain text', () => {
    const body = '<span data-type="math" data-latex="x^2" data-danger="yes"></span>'
    const result = questionSchema.safeParse(single({ body }))

    expect(result.success).toBe(true)
    if (result.success) {
      const sanitized = sanitizeQuestion(result.data)
      expect(sanitized.body).toBe('<span data-type="math" data-latex="x^2"></span>')
      expect(sanitized.bodyText).toContain('x^2')
    }
  })

  it('keeps images when the configured public media prefix is external', () => {
    const prefix = 'https://storage.example.test/object/public/media/'
    const result = createQuestionSchema({ mediaPublicUrlPrefix: prefix }).safeParse(single({
      body: `<p>Soal</p><img src="${prefix}abcdefghijklmnopqrstuvwxyz123456.webp" alt="gambar">`,
      options: [
        { text: `<img src="${prefix}abcdefghijklmnopqrstuvwxyz123456.webp" alt="opsi">`, isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    }))

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.body).toContain(`${prefix}abcdefghijklmnopqrstuvwxyz123456.webp`)
      expect(result.data.options[0]?.text).toContain(`${prefix}abcdefghijklmnopqrstuvwxyz123456.webp`)
    }
  })

  it('preserves formula sources in body and option round trips', () => {
    const body = '<p>Nilai <span data-type="math" data-latex="x\' &lt; y \\begin{matrix}a\\\\b\\end{matrix}"></span></p>'
    const options = [
      { text: '<span data-type="math" data-latex="x\' &lt; y"></span>', isCorrect: true },
      { text: 'B', isCorrect: false },
    ]
    const result = questionSchema.safeParse(single({ body, options }))

    expect(result.success).toBe(true)
    if (result.success) {
      const sanitized = sanitizeQuestion(result.data)
      expect(sanitized.body).toContain('data-latex="x\' &lt; y \\begin{matrix}a\\\\b\\end{matrix}"')
      expect(sanitized.bodyText).toContain('x\' < y \\begin{matrix}a\\\\b\\end{matrix}')
      expect(sanitized.options[0]?.text).toBe('<span data-type="math" data-latex="x\' &lt; y"></span>')
    }
  })

  it('rejects blank and oversized formulas in body and options', () => {
    expect(questionSchema.safeParse(single({ body: '<span data-type="math" data-latex="   "></span>' })).success).toBe(false)
    expect(questionSchema.safeParse(single({ body: `<span data-type="math" data-latex="${'x'.repeat(501)}"></span>` })).success).toBe(false)
    expect(questionSchema.safeParse(single({ options: [
      { text: '<span data-type="math" data-latex=""></span>', isCorrect: true },
      { text: 'B', isCorrect: false },
    ] })).success).toBe(false)
  })

  it('rejects empty body content including empty HTML and stripped containers', () => {
    for (const body of ['', '<p></p>', '<p>&nbsp;</p>', ' \n\t ', '<script>alert(1)</script>', '<noscript>alert(1)</noscript>', '<template>alert(1)</template>', '<plaintext>alert(1)']) {
      expect(questionSchema.safeParse(single({ body })).success).toBe(false)
    }
  })

  it('rejects options whose content is removed by sanitization', () => {
    expect(questionSchema.safeParse(single({ options: [
      { text: '<noscript>A</noscript>', isCorrect: true },
      { text: 'B', isCorrect: false },
    ] })).success).toBe(false)
  })

  it('rejects invalid category identifiers and client-supplied points', () => {
    expect(questionSchema.safeParse(single({ categoryId: 'not-a-cuid' })).success).toBe(false)
    expect(questionSchema.safeParse(single({ points: 10 })).success).toBe(false)
  })

  it('enforces SINGLE option count, non-empty options, and exactly one correct answer', () => {
    expect(questionSchema.safeParse(single({ options: [{ text: 'A', isCorrect: true }] })).success).toBe(false)
    expect(questionSchema.safeParse(single({ options: [{ text: 'A', isCorrect: false }, { text: 'B', isCorrect: false }] })).success).toBe(false)
    expect(questionSchema.safeParse(single({ options: [{ text: '', isCorrect: true }, { text: 'B', isCorrect: false }] })).success).toBe(false)
    expect(questionSchema.safeParse(single({ options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }] })).success).toBe(false)
  })

  it('enforces MULTIPLE option count, non-empty options, and at least one correct answer', () => {
    const base = { ...single(), type: 'MULTIPLE', options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: false }] }
    expect(questionSchema.safeParse({ ...base, options: [{ text: 'A', isCorrect: true }] }).success).toBe(false)
    expect(questionSchema.safeParse({ ...base, options: [{ text: '', isCorrect: true }, { text: 'B', isCorrect: false }] }).success).toBe(false)
    expect(questionSchema.safeParse({ ...base, options: [{ text: 'A', isCorrect: false }, { text: 'B', isCorrect: false }] }).success).toBe(false)
  })

  it('allows two to eight true/false statements but rejects empty and duplicate text', () => {
    const base = { ...single(), type: 'TRUE_FALSE' }
    expect(questionSchema.safeParse({ ...base, options: [{ text: 'A', isCorrect: true }, { text: 'B', isCorrect: true }] }).success).toBe(true)
    expect(questionSchema.safeParse({ ...base, options: [{ text: 'A', isCorrect: true }, { text: ' a ', isCorrect: false }] }).success).toBe(false)
    expect(questionSchema.safeParse({ ...base, options: [{ text: '', isCorrect: true }, { text: 'B', isCorrect: false }] }).success).toBe(false)
    expect(questionSchema.safeParse({ ...base, options: [{ text: 'A', isCorrect: true }] }).success).toBe(false)
    expect(questionSchema.safeParse({ ...base, options: Array.from({ length: 9 }, (_, index) => ({ text: `Pernyataan ${index}`, isCorrect: index % 2 === 0 })) }).success).toBe(false)
  })

  it('distinguishes true/false statements by their image media keys', () => {
    const base = { ...single(), type: 'TRUE_FALSE' }
    const image = (key: string) => `<img src="/api/media/${key}.webp" alt="gambar">`
    const first = 'a'.repeat(32)
    const second = 'b'.repeat(32)

    expect(questionSchema.safeParse({
      ...base,
      options: [{ text: image(first), isCorrect: true }, { text: image(second), isCorrect: false }],
    }).success).toBe(true)
    expect(questionSchema.safeParse({
      ...base,
      options: [{ text: image(first), isCorrect: true }, { text: image(first), isCorrect: false }],
    }).success).toBe(false)
  })

  it('accepts image-only options for every question type', () => {
    const image = (key: string) => `<img src="/api/media/${key}.webp" alt="gambar">`
    const first = 'c'.repeat(32)
    const second = 'd'.repeat(32)

    expect(questionSchema.safeParse(single({
      options: [{ text: image(first), isCorrect: true }, { text: image(second), isCorrect: false }],
    })).success).toBe(true)
    expect(questionSchema.safeParse({
      ...single(),
      type: 'MULTIPLE',
      options: [{ text: image(first), isCorrect: true }, { text: image(second), isCorrect: true }],
    }).success).toBe(true)
    expect(questionSchema.safeParse(matching({
      options: [
        { text: image(first), side: 'LEFT', matchKey: '1' },
        { text: image(second), side: 'LEFT', matchKey: '2' },
        { text: image(second), side: 'RIGHT', matchKey: '1' },
        { text: image(first), side: 'RIGHT', matchKey: '2' },
      ],
    })).success).toBe(true)
    expect(questionSchema.safeParse({
      ...single(),
      type: 'TRUE_FALSE',
      options: [{ text: image(first), isCorrect: true }, { text: image(second), isCorrect: false }],
    }).success).toBe(true)
  })

  it('enforces at least two matching pairs and one partner per left item', () => {
    expect(questionSchema.safeParse(matching({ options: matching().options.slice(0, 3) })).success).toBe(false)
    expect(questionSchema.safeParse(matching({ options: [
      { text: 'Satu', side: 'LEFT', matchKey: '1' },
      { text: 'Dua', side: 'LEFT', matchKey: '2' },
      { text: 'One', side: 'RIGHT', matchKey: '1' },
      { text: 'Two', side: 'RIGHT', matchKey: '3' },
    ] })).success).toBe(false)
    expect(questionSchema.safeParse(matching({ options: [
      { text: 'Satu', side: 'LEFT', matchKey: '1' },
      { text: 'Dua', side: 'LEFT', matchKey: '2' },
      { text: 'One', side: 'RIGHT', matchKey: '1' },
      { text: 'Also one', side: 'RIGHT', matchKey: '1' },
    ] })).success).toBe(false)
    expect(questionSchema.safeParse(matching({ options: [
      { text: '', side: 'LEFT', matchKey: '1' },
      { text: 'Dua', side: 'LEFT', matchKey: '2' },
      { text: 'One', side: 'RIGHT', matchKey: '1' },
      { text: 'Two', side: 'RIGHT', matchKey: '2' },
    ] })).success).toBe(false)
  })

  it('requires explanations to be plain text', () => {
    expect(questionSchema.safeParse(single({ explanation: '<strong>Geen</strong>' })).success).toBe(false)
    expect(questionSchema.safeParse(single({ explanation: 'Penjelasan biasa' })).success).toBe(true)
  })

  it('enforces body and option size limits', () => {
    expect(questionSchema.safeParse(single({ body: 'x'.repeat(QUESTION_BODY_MAX_LENGTH + 1) })).success).toBe(false)
    expect(questionSchema.safeParse(single({ options: [{ text: 'x'.repeat(QUESTION_OPTION_MAX_LENGTH + 1), isCorrect: true }, { text: 'B', isCorrect: false }] })).success).toBe(false)
  })

  it('uses Indonesian validation messages', () => {
    const result = questionSchema.safeParse(single({ body: '' }))
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error.issues.map(issue => issue.message).join(' ')).toContain('wajib diisi')
  })
})

describe('question sanitizer', () => {
  it('keeps the body formatting allowlist and removes unsafe markup', () => {
    const clean = sanitizer.body('<p onclick="alert(1)"><strong>A</strong> <em>B</em> <u>C</u><br><ul><li>D</li></ul></p><script>alert(1)</script><iframe src="https://evil.test"></iframe><img src="x"><svg><script>alert(1)</script></svg><a href="javascript:alert(1)">link</a><table><tr><td>bad</td></tr></table>')
    expect(clean).toContain('<strong>A</strong>')
    expect(clean).toContain('<em>B</em>')
    expect(clean).toContain('<u>C</u>')
    expect(clean).toContain('<br />')
    expect(clean).toContain('<table><tr><td>bad</td></tr></table>')
    expect(clean).not.toContain('<iframe')
    expect(clean).not.toMatch(/on\w+\s*=|script|img|svg|href|alert/i)
  })

  it('keeps inline formatting and safe tables for options', () => {
    const clean = sanitizer.option('<strong>A</strong><p>B</p><ul><li>C</li></ul><table><tr><th colspan="2">Header</th></tr><tr><td>D</td><td>E</td></tr></table><iframe src="x"></iframe><span style="color:red">F</span>')
    expect(clean).toContain('<strong>A</strong>')
    expect(clean).toContain('<table><tr><th colspan="2">Header</th></tr><tr><td>D</td><td>E</td></tr></table>')
    expect(clean).not.toMatch(/<p|<ul|<li|iframe|style|<span/i)
  })

  it('supports adding allowlisted elements through configuration', () => {
    const configured = createSanitizer({ bodyAllowedTags: ['p', 'mark'] })
    expect(configured.body('<mark>ditandai</mark><strong>dihapus</strong>')).toBe('<mark>ditandai</mark>')
  })

  it('normalizes plain text and treats images and formulas as content', () => {
    expect(toPlainText('<p>  A&nbsp; B </p><br> C')).toBe('A B C')
    expect(toPlainText('<p>&nbsp;</p>')).toBe('')
    expect(toPlainText('<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp">')).toBe('')
    expect(toPlainText('<span data-type="math" data-latex="x^2"></span>')).toBe('x^2')
    expect(questionSchema.safeParse(single({ body: '<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="gambar">' })).success).toBe(true)
    expect(questionSchema.safeParse(single({ body: '<span data-type="math" data-latex="x^2"></span>' })).success).toBe(true)
    expect(sanitizer.body('<span data-type="math" data-latex="x^2" data-danger="yes"></span>')).toBe('<span data-type="math" data-latex="x^2"></span>')
  })

  it('rejects an image with an invalid media key', () => {
    expect(questionSchema.safeParse(single({ body: '<img src="/api/media/not-a-key" alt="gambar">' })).success).toBe(false)
    expect(questionSchema.safeParse(single({ body: '<p>Soal</p><img src="/api/media/not-a-key" alt="gambar">' })).success).toBe(false)
    expect(questionSchema.safeParse(single({ body: '<p>Soal</p><img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.svg" alt="gambar">' })).success).toBe(false)
  })

  it('returns sanitized body and bodyText, while ignoring no client points', () => {
    const result = sanitizeQuestion(single())
    expect(result.body).toBe('<p>Pilih jawaban yang benar</p>')
    expect(result.bodyText).toBe('Pilih jawaban yang benar')
    expect(result).not.toHaveProperty('points')
  })
})
