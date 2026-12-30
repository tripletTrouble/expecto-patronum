import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createSanitizer } from '../../shared/question-validation'
import { createAutosaveQueue } from '../../app/composables/useExamAutosave'
import { calculateMatchingLines, connectMatchingPair, normalizeMatchingPairs, removeMatchingPair } from '../../app/components/exam/matching-pairs'
import { createPlayerContentRenderer } from '../../app/components/exam/player-content'
import { renderRichText } from '../../app/utils/rich-text-renderer'
import {
  clearTrueFalseAnswer,
  normalizeMultipleAnswer,
  normalizeSingleAnswer,
  normalizeTrueFalseAnswer,
  selectSingleAnswer,
  setTrueFalseAnswer,
  toggleMultipleAnswer,
} from '../../app/components/exam/player-answers'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('exam player answer normalization', () => {
  it('restores only one valid single-choice option', () => {
    expect(normalizeSingleAnswer(['missing', 'option-2'], ['option-1', 'option-2'])).toBe('option-2')
    expect(normalizeSingleAnswer({ option: 'option-1' }, ['option-1'])).toBeNull()
  })

  it('restores unique valid multiple-choice options in saved order', () => {
    expect(normalizeMultipleAnswer(['option-2', 'missing', 'option-2', 'option-1'], ['option-1', 'option-2']))
      .toEqual(['option-2', 'option-1'])
  })

  it('restores only boolean values for known true-false statements', () => {
    expect(normalizeTrueFalseAnswer({ first: true, second: false, missing: 'true' }, ['first', 'second']))
      .toEqual({ first: true, second: false })
    expect(normalizeTrueFalseAnswer([], ['first'])).toEqual({})
  })

  it('produces single-choice selections and supports clearing through an empty array', () => {
    expect(selectSingleAnswer('option-1', ['option-1', 'option-2'])).toEqual(['option-1'])
    expect(selectSingleAnswer('missing', ['option-1'])).toEqual([])
  })

  it('toggles multiple-choice selections and can return to empty', () => {
    const selected = toggleMultipleAnswer([], 'option-1', ['option-1', 'option-2'])
    expect(selected).toEqual(['option-1'])
    expect(toggleMultipleAnswer(selected, 'option-2', ['option-1', 'option-2'])).toEqual(['option-1', 'option-2'])
    expect(toggleMultipleAnswer(selected, 'option-1', ['option-1', 'option-2'])).toEqual([])
  })

  it('sets, changes, and clears true-false answers', () => {
    const answered = setTrueFalseAnswer({}, 'statement-1', true, ['statement-1', 'statement-2'])
    expect(setTrueFalseAnswer(answered, 'statement-1', false, ['statement-1'])).toEqual({ 'statement-1': false })
    expect(clearTrueFalseAnswer(answered, 'statement-1')).toEqual({})
  })

  it('sends player-shaped answers through the autosave queue', async () => {
    const save = vi.fn().mockResolvedValue({ serverTime: '2026-01-01T00:00:00.000Z' })
    const queue = createAutosaveQueue({ save, debounceMs: 0 })
    const response = toggleMultipleAnswer([], 'option-1', ['option-1', 'option-2'])

    queue.enqueue('question-1', response)
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()

    expect(save).toHaveBeenCalledWith('question-1', ['option-1'])
    queue.stop()
  })
})

describe('exam player content renderer', () => {
  it('renders math formulas the same way as the question preview', () => {
    const source = '<p>Hasil <span data-type="math" data-latex="\\frac{1}{2}"></span></p>'
    const mediaPublicUrlPrefix = '/api/media/'
    const player = createPlayerContentRenderer(mediaPublicUrlPrefix)
    const previewSanitizer = createSanitizer({ mediaPublicUrlPrefix })

    expect(player.render(source, 'body')).toBe(renderRichText(previewSanitizer.body(source)))
  })

  it('sanitizes rich text and adds lazy image loading', () => {
    const renderer = createPlayerContentRenderer('/api/media/')
    const rendered = renderer.render('<p>Aman</p><script>alert(1)</script><img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" width="320" height="180">', 'body')
    const renderedOption = renderer.render('<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="opsi">', 'option')

    expect(rendered).toContain('Aman')
    expect(rendered).toContain('loading="lazy"')
    expect(rendered).toContain('width="320"')
    expect(rendered).not.toContain('<script')
    expect(rendered).not.toContain('alert(1)')
    expect(renderedOption).toContain('src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp"')
    expect(renderedOption).toContain('loading="lazy"')
  })
})

describe('matching pair state', () => {
  const leftIds = ['left-1', 'left-2', 'left-3']
  const rightIds = ['right-1', 'right-2', 'right-3']

  it('filters malformed and duplicate saved pairs while preserving left order', () => {
    expect(normalizeMatchingPairs([
      { leftId: 'left-2', rightId: 'right-2' },
      { leftId: 'left-1', rightId: 'right-1' },
      { leftId: 'left-3', rightId: 'right-2' },
      { leftId: 'missing', rightId: 'right-3' },
    ], leftIds, rightIds)).toEqual([
      { leftId: 'left-1', rightId: 'right-1' },
      { leftId: 'left-2', rightId: 'right-2' },
    ])
  })

  it('connects a pair and replaces either conflicting connection', () => {
    const initial = [{ leftId: 'left-1', rightId: 'right-1' }]
    expect(connectMatchingPair(initial, 'left-1', 'right-2', leftIds, rightIds))
      .toEqual([{ leftId: 'left-1', rightId: 'right-2' }])
    expect(connectMatchingPair(initial, 'left-2', 'right-1', leftIds, rightIds))
      .toEqual([{ leftId: 'left-2', rightId: 'right-1' }])
  })

  it('removes a connection when the same pair is selected again', () => {
    expect(connectMatchingPair([{ leftId: 'left-1', rightId: 'right-1' }], 'left-1', 'right-1', leftIds, rightIds))
      .toEqual([])
  })

  it('removes a pair by either item id', () => {
    const pairs = [
      { leftId: 'left-1', rightId: 'right-1' },
      { leftId: 'left-2', rightId: 'right-2' },
    ]
    expect(removeMatchingPair(pairs, 'left-1', leftIds, rightIds)).toEqual([{ leftId: 'left-2', rightId: 'right-2' }])
    expect(removeMatchingPair(pairs, 'right-2', leftIds, rightIds)).toEqual([{ leftId: 'left-1', rightId: 'right-1' }])
  })

  it('calculates connector endpoints from current item rectangles', () => {
    const lines = calculateMatchingLines(
      [{ leftId: 'left-1', rightId: 'right-1' }],
      { left: 10, top: 20, right: 410, height: 300 },
      () => ({ left: 20, right: 180, top: 40, height: 40 }),
      () => ({ left: 240, right: 390, top: 80, height: 60 }),
    )
    expect(lines).toEqual([{ x1: 170, y1: 40, x2: 230, y2: 90 }])
  })
})
