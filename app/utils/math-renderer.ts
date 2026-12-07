import katex from 'katex'

export const MAX_LATEX_LENGTH = 500

export type MathRenderResult
  = | { success: true, html: string }
    | { success: false, error: string }

export function renderMath(latex: string): MathRenderResult {
  if (latex.length === 0) return { success: false, error: 'Rumus tidak boleh kosong' }
  if (latex.length > MAX_LATEX_LENGTH) return { success: false, error: `Rumus maksimal ${MAX_LATEX_LENGTH} karakter` }

  try {
    const html = katex.renderToString(latex, {
      displayMode: false,
      throwOnError: false,
      strict: 'warn',
      trust: false,
      maxExpand: 100,
      maxSize: 10,
      errorColor: '#fda4af',
    })
    return html.includes('katex-error')
      ? { success: false, error: 'Rumus tidak valid' }
      : { success: true, html }
  }
  catch {
    return { success: false, error: 'Rumus tidak valid' }
  }
}

export function renderMathElement(latex: string) {
  const result = renderMath(latex)
  return result.success ? result.html : ''
}
