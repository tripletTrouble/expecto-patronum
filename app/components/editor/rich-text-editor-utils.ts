import sanitizeHtml from 'sanitize-html'

import {
  BODY_ALLOWED_TAGS,
  OPTION_ALLOWED_TAGS,
  createSanitizer,
} from '#shared/question-validation'

function getEditorSanitizer() {
  try {
    const config = useRuntimeConfig()
    return createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
  }
  catch {
    // Unit tests call this utility outside Nuxt's runtime context.
    return createSanitizer()
  }
}

export function sanitizeEditorContent(html: string, mode: 'body' | 'option') {
  const editorSanitizer = getEditorSanitizer()
  if (mode === 'body') return editorSanitizer.body(html)
  return editorSanitizer.option(sanitizePastedContent(html, mode))
}

export function editorContentNeedsSync(currentEditorHtml: string, modelValue: string, mode: 'body' | 'option') {
  return sanitizeEditorContent(modelValue, mode) !== sanitizeEditorContent(currentEditorHtml, mode)
}

export function sanitizePastedContent(html: string, mode: 'body' | 'option') {
  const allowedTags = mode === 'body' ? BODY_ALLOWED_TAGS : OPTION_ALLOWED_TAGS
  const sanitized = sanitizeHtml(html, {
    allowedTags: [...allowedTags, 'img'],
    allowedAttributes: {
      img: ['src', 'alt'],
      span: ['data-type', 'data-latex'],
      th: ['colspan', 'rowspan', 'colwidth'],
      td: ['colspan', 'rowspan', 'colwidth'],
    },
    // Keep absolute media URLs through this first pass. The configured editor
    // sanitizer below removes every image outside the application's media prefix.
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
  })
  const editorSanitizer = getEditorSanitizer()
  const safeContent = mode === 'body'
    ? editorSanitizer.body(sanitized)
    : editorSanitizer.option(stripBlockElements(sanitized))

  return safeContent
}

function stripBlockElements(html: string) {
  return html.replace(/<\/?(?:p|div|h[1-6]|ul|ol|li|blockquote|pre|section|article|header|footer)[^>]*>/gi, '')
}
