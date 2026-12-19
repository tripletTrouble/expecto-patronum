import { describe, expect, it } from 'vitest'

import { connectMatchingPair, normalizeMatchingPairs, removeMatchingPair } from '../../app/components/exam/matching-pairs'
import { createPlayerContentRenderer } from '../../app/components/exam/player-content'
import { normalizeMultipleAnswer, normalizeSingleAnswer, normalizeTrueFalseAnswer } from '../../app/components/exam/player-answers'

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
})

describe('exam player content renderer', () => {
  it('sanitizes rich text and adds lazy image loading', () => {
    const renderer = createPlayerContentRenderer('/api/media/')
    const rendered = renderer.render('<p>Aman</p><script>alert(1)</script><img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" width="320" height="180">', 'body')

    expect(rendered).toContain('Aman')
    expect(rendered).toContain('loading="lazy"')
    expect(rendered).toContain('width="320"')
    expect(rendered).not.toContain('<script')
    expect(rendered).not.toContain('alert(1)')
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
})
