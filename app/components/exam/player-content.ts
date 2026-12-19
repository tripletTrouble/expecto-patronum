import { createSanitizer, type SanitizerTarget } from '#shared/question-validation'
import { renderRichText } from '../../utils/rich-text-renderer'

export type PlayerSanitizer = ReturnType<typeof createSanitizer>

export function createPlayerContentRenderer(mediaPublicUrlPrefix?: string) {
  const sanitizer = createSanitizer({ mediaPublicUrlPrefix })

  return {
    sanitizer,
    render(html: string, target: SanitizerTarget) {
      const safeHtml = target === 'body' ? sanitizer.body(html) : sanitizer.option(html)
      return renderRichText(safeHtml).replace(/<img\b/gi, '<img loading="lazy" decoding="async"')
    },
  }
}
