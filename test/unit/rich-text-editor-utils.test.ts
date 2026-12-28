import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  editorContentNeedsSync,
  sanitizeEditorContent,
  sanitizePastedContent,
} from '../../app/components/editor/rich-text-editor-utils'

afterEach(() => vi.unstubAllEnvs())

describe('rich text editor sanitization', () => {
  it('keeps uploaded images with alt text and removes external images', () => {
    const result = sanitizeEditorContent(
      '<p>Soal</p><img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="diagram"><img src="https://example.com/image.webp" alt="external"><img src="data:image/png;base64,abc">',
      'body',
    )

    expect(result).toContain('src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp"')
    expect(result).toContain('alt="diagram"')
    expect(result).not.toContain('example.com')
    expect(result).not.toContain('data:image')
  })

  it('keeps configured external media URLs in option content', () => {
    const prefix = 'https://storage.example.test/object/public/media/'
    vi.stubEnv('MEDIA_PUBLIC_URL_PREFIX', prefix)

    const result = sanitizeEditorContent(
      `<img src="${prefix}abcdefghijklmnopqrstuvwxyz123456.webp" alt="opsi">`,
      'option',
    )

    expect(result).toContain(`src="${prefix}abcdefghijklmnopqrstuvwxyz123456.webp"`)
    expect(result).toContain('alt="opsi"')
  })

  it('keeps the full editor allowlist and removes unsupported markup', () => {
    const result = sanitizeEditorContent(
      '<p><strong>tebal</strong> <em>miring</em> <u>garis</u> <sub>bawah</sub> <sup>atas</sup></p><ul><li>item</li></ul><img src="x"><a href="https://example.com">tautan</a>',
      'body',
    )

    expect(result).toContain('<strong>tebal</strong>')
    expect(result).toContain('<ul><li>item</li></ul>')
    expect(result).not.toMatch(/img|href|tautan/i)
  })

  it('keeps safe table markup in the full editor', () => {
    const result = sanitizeEditorContent(
      '<table><thead><tr><th colspan="2">Header</th></tr></thead><tbody><tr><td>Left</td><td>Right</td></tr></tbody></table>',
      'body',
    )

    expect(result).toContain('<table>')
    expect(result).toContain('<th colspan="2">Header</th>')
    expect(result).toContain('<td>Left</td>')
  })

  it('keeps safe table markup in option content', () => {
    const result = sanitizeEditorContent(
      '<table><thead><tr><th colspan="2">Header</th></tr></thead><tbody><tr><td>Left</td><td>Right</td></tr></tbody></table>',
      'option',
    )

    expect(result).toContain('<table>')
    expect(result).toContain('<th colspan="2">Header</th>')
    expect(result).toContain('<td>Right</td>')
  })

  it('does not reset the editor when only unsanitized table attributes differ', () => {
    const currentEditorHtml = '<table style="min-width: 300px"><colgroup><col style="min-width: 100px"><col style="min-width: 100px"></colgroup><tbody><tr><th><p>A</p></th><th><p>B</p></th></tr></tbody></table>'
    const modelValue = sanitizeEditorContent(currentEditorHtml, 'body')

    expect(editorContentNeedsSync(currentEditorHtml, modelValue, 'body')).toBe(false)
  })

  it('keeps only inline formatting for the compact editor', () => {
    const result = sanitizeEditorContent('<p><strong>A</strong></p><ul><li>B</li></ul><div>C</div>', 'option')

    expect(result).toBe('<strong>A</strong>BC')
    expect(result).not.toMatch(/p|ul|li|div/i)
  })

  it('cleans pasted web and Word markup before inserting it', () => {
    const result = sanitizePastedContent(
      '<p class="MsoNormal"><strong>A</strong><span style="color:red">B</span></p><table><tr><td>C</td></tr></table><script>alert(1)</script>',
      'body',
    )

    expect(result).toContain('<p><strong>A</strong>B</p>')
    expect(result).toContain('<table>')
    expect(result).toContain('<td>C</td>')
    expect(result).not.toMatch(/class|style|script|alert/i)
  })

  it('canonicalizes paragraph-backed compact documents for model comparisons', () => {
    expect(sanitizeEditorContent('<p><strong>A</strong></p>', 'option')).toBe('<strong>A</strong>')
    expect(sanitizeEditorContent('<strong>A</strong>', 'option')).toBe('<strong>A</strong>')
  })

  it('removes block elements from compact pasted content', () => {
    const result = sanitizePastedContent('<p><strong>A</strong></p><div>B</div><ul><li>C</li></ul>', 'option')

    expect(result).toBe('<strong>A</strong>BC')
  })
})
