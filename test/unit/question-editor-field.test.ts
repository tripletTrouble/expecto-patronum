import { describe, expect, it } from 'vitest'

import { hasRenderableQuestionFieldContent } from '../../app/components/teacher/questions/question-editor-field-utils'

describe('question editor field content', () => {
  it('treats empty paragraphs as placeholders', () => {
    expect(hasRenderableQuestionFieldContent('<p><br></p>')).toBe(false)
    expect(hasRenderableQuestionFieldContent('&nbsp;')).toBe(false)
  })

  it('keeps formula-only and image-only fields as content', () => {
    expect(hasRenderableQuestionFieldContent('<span data-type="math" data-latex="x^2"></span>')).toBe(true)
    expect(hasRenderableQuestionFieldContent('<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="diagram">')).toBe(true)
  })

  it('recognises formatted text without relying on preview markup', () => {
    expect(hasRenderableQuestionFieldContent('<p><strong>Opsi</strong></p>')).toBe(true)
  })
})
