import { describe, expect, it } from 'vitest'

import { MAX_LATEX_LENGTH, renderMath } from '../../app/utils/math-renderer'
import { renderRichText } from '../../app/utils/rich-text-renderer'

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

  it('renders invalid formulas as an error state', () => {
    const rendered = renderRichText('<span data-type="math" data-latex="\\frac{"></span>')

    expect(rendered).toContain('math-formula--error')
    expect(rendered).toContain('Rumus')
  })
})
