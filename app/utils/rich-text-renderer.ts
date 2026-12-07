import { renderMath } from './math-renderer'

export function renderRichText(html: string) {
  return html.replace(/<span\b([^>]*)data-type=["']math["']([^>]*)>(?:<\/span>)?/gi, (full, before: string, after: string) => {
    const attributes = `${before} ${after}`
    const latex = attributes.match(/\bdata-latex=["']([^"']*)["']/i)?.[1] ?? ''
    const result = renderMath(latex)
    if (result.success) return `<span class="math-formula">${result.html}</span>`
    return `<span class="math-formula math-formula--error" role="img" aria-label="${escapeAttribute(result.error)}">⚠ ${escapeHtml(result.error)}</span>`
  })
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(value: string) {
  return escapeHtml(value).replace(/"/g, '&quot;')
}
