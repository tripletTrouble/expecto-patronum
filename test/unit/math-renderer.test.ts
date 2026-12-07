import { describe, expect, it } from 'vitest'

import { MAX_LATEX_LENGTH, renderMath } from '../../app/utils/math-renderer'
import { renderRichText } from '../../app/utils/rich-text-renderer'
import { sanitizer, toPlainText } from '../../shared/question-validation'

describe('math renderer', () => {
  it('renders valid inline LaTeX', () => {
    const result = renderMath('x^2 + y^2')

    expect(result.success).toBe(true)
    if (result.success) expect(result.html).toContain('katex')
  })

  it('returns an error for invalid or oversized input', () => {
    expect(renderMath('\\frac{').success).toBe(false)
    expect(renderMath('x'.repeat(MAX_LATEX_LENGTH + 1)).success).toBe(false)
  })

  it('renders formulas inside rich text and preserves surrounding text', () => {
    const rendered = renderRichText('<p>Hasil <span data-type="math" data-latex="x^2"></span>.</p>')

    expect(rendered).toContain('Hasil')
    expect(rendered).toContain('katex')
  })

  it('decodes formula entities before rendering', () => {
    const rendered = renderRichText('<span data-type="math" data-latex="x\' &lt; y"></span>')

    expect(rendered).toContain('katex')
    expect(rendered).not.toContain('math-formula--error')
  })

  it('preserves an entity-like formula source from save to preview', () => {
    const source = '\\text{\\&lt;}'
    const html = '<span data-type="math" data-latex="\\text{\\&amp;lt;}"></span>'
    const saved = sanitizer.body(html)
    const expected = renderMath(source)

    expect(saved).toBe(html)
    expect(toPlainText(saved)).toBe(source)
    expect(expected.success).toBe(true)
    if (expected.success) {
      expect(renderRichText(saved)).toBe(`<span class="math-formula">${expected.html}</span>`)
    }
  })

  it('renders invalid formulas as an error state', () => {
    const rendered = renderRichText('<span data-type="math" data-latex="\\frac{"></span>')

    expect(rendered).toContain('math-formula--error')
    expect(rendered).toContain('Rumus')
  })
})
