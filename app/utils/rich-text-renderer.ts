import { renderMath } from './math-renderer'

export function renderRichText(html: string) {
  return html.replace(/<span\b([^>]*)data-type=["']math["']([^>]*)>(?:<\/span>)?/gi, (full, before: string, after: string) => {
    const attributes = `${before} ${after}`
    const latex = decodeHtmlEntities(getAttribute(attributes, 'data-latex') ?? '')
    const result = renderMath(latex)
    if (result.success) return `<span class="math-formula">${result.html}</span>`
    return `<span class="math-formula math-formula--error" role="img" aria-label="${escapeAttribute(result.error)}">⚠ ${escapeHtml(result.error)}</span>`
  })
}

function getAttribute(attributes: string, name: string) {
  const match = attributes.match(new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i'))
  return match?.[1] ?? match?.[2]
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(value: string) {
  return escapeHtml(value).replace(/"/g, '&quot;')
}

function decodeHtmlEntities(value: string) {
  return value.replace(/&(nbsp|amp|lt|gt|quot|#39|#x27);/gi, (entity, name: string) => {
    switch (name.toLowerCase()) {
      case 'nbsp': return ' '
      case 'amp': return '&'
      case 'lt': return '<'
      case 'gt': return '>'
      case 'quot': return '"'
      case '#39':
      case '#x27': return '\''
      default: return entity
    }
  })
}
