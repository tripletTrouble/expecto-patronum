import sanitizeHtml, { type SanitizeHtmlOptions } from 'sanitize-html'
import { z } from 'zod'

export const QUESTION_BODY_MAX_LENGTH = 50_000
export const QUESTION_OPTION_MAX_LENGTH = 10_000
export const LATEX_MAX_LENGTH = 500

export const BODY_ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'table',
  'colgroup',
  'col',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'span',
] as const

export const INLINE_ALLOWED_TAGS = ['strong', 'b', 'em', 'i', 'u', 'sub', 'sup', 'span'] as const
const TABLE_ALLOWED_TAGS = ['table', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'] as const
export const OPTION_ALLOWED_TAGS = [...INLINE_ALLOWED_TAGS, ...TABLE_ALLOWED_TAGS] as const
export const MEDIA_KEY_PATTERN = /^[A-Za-z0-9_-]{32}\.webp$/

export function isValidMediaKey(key: string) {
  return MEDIA_KEY_PATTERN.test(key)
}

function isAllowedMediaSource(source: string, mediaPublicUrlPrefix: string) {
  if (!source.startsWith(mediaPublicUrlPrefix)) return false
  try {
    return isValidMediaKey(decodeURIComponent(source.slice(mediaPublicUrlPrefix.length)))
  }
  catch {
    return false
  }
}

function hasInvalidActiveMediaSource(html: string, prefix = getDefaultMediaPublicUrlPrefix()) {
  return [...html.matchAll(/<img\b[^>]*\bsrc=["']([^"']*)["'][^>]*>/gi)]
    .some(match => match[1]?.startsWith(prefix) && !isAllowedMediaSource(match[1], prefix))
}

const baseSanitizerOptions: SanitizeHtmlOptions = {
  allowedAttributes: {},
  allowedSchemes: [],
  allowProtocolRelative: false,
  disallowedTagsMode: 'completelyDiscard',
}

export type SanitizerTarget = 'body' | 'option'

export interface SanitizerConfig {
  bodyAllowedTags?: readonly string[]
  optionAllowedTags?: readonly string[]
  mediaPublicUrlPrefix?: string
}

function sanitizeContent(html: string, allowedTags: readonly string[], mediaPublicUrlPrefix?: string) {
  const imageAllowed = Boolean(mediaPublicUrlPrefix)
  const sanitized = sanitizeHtml(`<div>${html}</div>`, {
    ...baseSanitizerOptions,
    allowedTags: ['div', ...(imageAllowed ? ['img'] : []), ...allowedTags],
    allowedAttributes: {
      ...(imageAllowed ? { img: ['src', 'alt', 'width', 'height'] } : {}),
      th: ['colspan', 'rowspan', 'colwidth'],
      td: ['colspan', 'rowspan', 'colwidth'],
      span: ['data-type', 'data-latex'],
    },
    // The source is still restricted to the configured media prefix below.
    allowedSchemes: imageAllowed ? ['http', 'https'] : [],

  })
  const content = sanitized.startsWith('<div>') && sanitized.endsWith('</div>')
    ? sanitized.slice(5, -6)
    : sanitized
  const formulas = content.replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (full, attributes: string, inner: string) => {
    if (getAttribute(attributes, 'data-type')?.toLowerCase() !== 'math') return inner
    const latex = decodeHtmlEntities(getAttribute(attributes, 'data-latex') ?? '')
    return latex.length <= LATEX_MAX_LENGTH ? `<span data-type="math" data-latex="${escapeAttribute(latex)}"></span>` : ''
  })
  if (!mediaPublicUrlPrefix) return formulas
  return formulas.replace(/<img\b[^>]*>/gi, (image) => {
    const source = image.match(/\bsrc=["']([^"']*)["']/i)?.[1]
    return source && isAllowedMediaSource(source, mediaPublicUrlPrefix) ? image : ''
  })
}

function getAttribute(attributes: string, name: string) {
  const match = attributes.match(new RegExp(`\\b${name}=(?:"([^"]*)"|'([^']*)')`, 'i'))
  return match?.[1] ?? match?.[2]
}

function escapeAttribute(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function extractFormulaText(html: string) {
  return [...html.matchAll(/<span\b([^>]*)>(?:[\s\S]*?)<\/span>/gi)]
    .filter(match => getAttribute(match[1] ?? '', 'data-type')?.toLowerCase() === 'math')
    .map(match => getAttribute(match[1] ?? '', 'data-latex') ?? '')
    .join(' ')
}

function hasInvalidFormula(html: string) {
  return [...html.matchAll(/<span\b([^>]*)>(?:[\s\S]*?)<\/span>/gi)]
    .filter(match => getAttribute(match[1] ?? '', 'data-type')?.toLowerCase() === 'math')
    .some((match) => {
      const latex = decodeHtmlEntities(getAttribute(match[1] ?? '', 'data-latex') ?? '')
      return latex.trim().length === 0 || latex.length > LATEX_MAX_LENGTH
    })
}

function trueFalseSignature(html: string) {
  let cursor = 0
  let signature = ''
  for (const match of html.matchAll(/<span\b([^>]*)>(?:[\s\S]*?)<\/span>/gi)) {
    const start = match.index ?? 0
    signature += normalizeProse(html.slice(cursor, start))
    const attributes = match[1] ?? ''
    if (getAttribute(attributes, 'data-type')?.toLowerCase() === 'math') {
      signature += `\u0000${decodeHtmlEntities(getAttribute(attributes, 'data-latex') ?? '')}\u0000`
    }
    else {
      signature += normalizeProse(match[0])
    }
    cursor = start + match[0].length
  }
  return `${signature}${normalizeProse(html.slice(cursor))}`.trim()
}

function normalizeProse(html: string) {
  let cursor = 0
  let normalized = ''
  for (const match of html.matchAll(/<img\b[^>]*\bsrc=["']([^"']*)["'][^>]*>/gi)) {
    const start = match.index ?? 0
    normalized += normalizeProseText(html.slice(cursor, start))
    normalized += `\u0001${decodeHtmlEntities(match[1] ?? '')}\u0001`
    cursor = start + match[0].length
  }
  return `${normalized}${normalizeProseText(html.slice(cursor))}`
}

function normalizeProseText(html: string) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').toLocaleLowerCase()
}

function getDefaultMediaPublicUrlPrefix() {
  if (process.env.STORAGE_DRIVER === 'supabase' && process.env.SUPABASE_URL) {
    const bucket = encodeURIComponent(process.env.SUPABASE_STORAGE_BUCKET ?? 'media')
    return `${process.env.SUPABASE_URL}/storage/v1/object/public/${bucket}/`
  }
  return process.env.MEDIA_PUBLIC_URL_PREFIX ?? '/api/media/'
}

export function createSanitizer(config: SanitizerConfig = {}) {
  const bodyAllowedTags = [...(config.bodyAllowedTags ?? BODY_ALLOWED_TAGS)]
  const optionAllowedTags = [...(config.optionAllowedTags ?? OPTION_ALLOWED_TAGS)]
  const mediaPublicUrlPrefix = config.mediaPublicUrlPrefix ?? getDefaultMediaPublicUrlPrefix()

  return {
    body: (html: string) => sanitizeContent(html, bodyAllowedTags, mediaPublicUrlPrefix),
    option: (html: string) => sanitizeContent(html, optionAllowedTags, mediaPublicUrlPrefix),
  }
}

export const sanitizer = createSanitizer()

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

export function toPlainText(html: string) {
  return decodeHtmlEntities(`${html.replace(/<span\b[^>]*data-type=["']math["'][^>]*>.*?<\/span>/gi, '')} ${extractFormulaText(html)}`.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

function hasText(html: string) {
  return toPlainText(html).length > 0 || /<img\b[^>]*>/i.test(html)
}

const commonQuestionFields = {
  categoryId: z.string().cuid('Kategori tidak valid'),
  explanation: z.string().max(QUESTION_BODY_MAX_LENGTH, 'Penjelasan terlalu panjang').refine(value => !/<[^>]+>/.test(value), 'Penjelasan harus berupa teks biasa').optional(),
} as const

export function createQuestionSchema(config: SanitizerConfig = {}) {
  const configuredSanitizer = createSanitizer(config)
  const mediaPublicUrlPrefix = config.mediaPublicUrlPrefix ?? getDefaultMediaPublicUrlPrefix()
  const richText = z.string().max(QUESTION_BODY_MAX_LENGTH, 'Teks soal terlalu panjang')
  const optionText = z.string().max(QUESTION_OPTION_MAX_LENGTH, 'Teks opsi terlalu panjang')
  const nonEmptyRichText = richText
    .refine(value => !hasInvalidActiveMediaSource(value, mediaPublicUrlPrefix) && !hasInvalidFormula(value) && hasText(configuredSanitizer.body(value)), 'Isi soal wajib diisi')
    .transform(value => configuredSanitizer.body(value))
  const nonEmptyOptionText = optionText
    .refine(value => !hasInvalidActiveMediaSource(value, mediaPublicUrlPrefix) && !hasInvalidFormula(value) && hasText(configuredSanitizer.option(value)), 'Teks opsi wajib diisi')
    .transform(value => configuredSanitizer.option(value))

  const singleSchema = z.object({
    ...commonQuestionFields,
    type: z.literal('SINGLE'),
    body: nonEmptyRichText,
    options: z.array(z.object({ text: nonEmptyOptionText, isCorrect: z.boolean() }).strict())
      .min(2, 'Soal pilihan tunggal harus memiliki minimal 2 opsi')
      .superRefine((options, context) => {
        if (options.filter(option => option.isCorrect).length !== 1) {
          context.addIssue({ code: 'custom', message: 'Soal pilihan tunggal harus memiliki tepat 1 jawaban benar' })
        }
      }),
  }).strict()

  const multipleSchema = z.object({
    ...commonQuestionFields,
    type: z.literal('MULTIPLE'),
    body: nonEmptyRichText,
    options: z.array(z.object({ text: nonEmptyOptionText, isCorrect: z.boolean() }).strict())
      .min(2, 'Soal pilihan ganda harus memiliki minimal 2 opsi')
      .superRefine((options, context) => {
        if (!options.some(option => option.isCorrect)) {
          context.addIssue({ code: 'custom', message: 'Soal pilihan ganda harus memiliki minimal 1 jawaban benar' })
        }
      }),
  }).strict()

  const trueFalseSchema = z.object({
    ...commonQuestionFields,
    type: z.literal('TRUE_FALSE'),
    body: nonEmptyRichText,
    options: z.array(z.object({ text: nonEmptyOptionText, isCorrect: z.boolean() }).strict())
      .min(2, 'Soal benar atau salah harus memiliki minimal 2 pernyataan')
      .max(8, 'Soal benar atau salah harus memiliki maksimal 8 pernyataan')
      .superRefine((options, context) => {
        const signatures = options.map(option => trueFalseSignature(option.text))
        if (new Set(signatures).size !== signatures.length) {
          context.addIssue({ code: 'custom', message: 'Pernyataan benar atau salah tidak boleh duplikat' })
        }
      }),
  }).strict()

  const matchingSchema = z.object({
    ...commonQuestionFields,
    type: z.literal('MATCHING'),
    body: nonEmptyRichText,
    options: z.array(z.object({
      text: nonEmptyOptionText,
      side: z.enum(['LEFT', 'RIGHT'], { error: 'Sisi pasangan tidak valid' }),
      matchKey: z.string().trim().min(1, 'Pasangan wajib diisi'),
      isCorrect: z.boolean().optional(),
    }).strict())
      .min(4, 'Soal mencocokkan harus memiliki minimal 2 pasangan')
      .superRefine((options, context) => {
        const left = options.filter(option => option.side === 'LEFT')
        const right = options.filter(option => option.side === 'RIGHT')
        if (left.length < 2 || right.length < 2) {
          context.addIssue({ code: 'custom', message: 'Soal mencocokkan harus memiliki minimal 2 pasangan' })
        }
        if (left.some(option => !right.some(candidate => candidate.matchKey === option.matchKey))) {
          context.addIssue({ code: 'custom', message: 'Setiap item kiri harus memiliki pasangan kanan' })
        }
        const leftKeys = left.map(option => option.matchKey)
        const rightKeys = right.map(option => option.matchKey)
        if (new Set(leftKeys).size !== left.length || new Set(rightKeys).size !== right.length || left.length !== right.length) {
          context.addIssue({ code: 'custom', message: 'Setiap item harus memiliki tepat satu pasangan' })
        }
      }),
  }).strict()

  return z.discriminatedUnion('type', [singleSchema, multipleSchema, trueFalseSchema, matchingSchema])
}

export const questionSchema = createQuestionSchema()

export type QuestionInput = z.infer<typeof questionSchema>

export function sanitizeQuestion(input: QuestionInput, config: SanitizerConfig = {}) {
  const configuredSanitizer = createSanitizer(config)
  const body = configuredSanitizer.body(input.body)
  const explanation = input.explanation === undefined ? undefined : toPlainText(input.explanation) ? configuredSanitizer.body(input.explanation) : ''
  const options = input.options.map(option => ({
    ...option,
    text: configuredSanitizer.option(option.text),
  }))

  return {
    ...input,
    body,
    bodyText: toPlainText(body),
    ...(explanation === undefined ? {} : { explanation }),
    options,
  }
}
