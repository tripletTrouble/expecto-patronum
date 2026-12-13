import { describe, expect, it } from 'vitest'

import { buildExamSnapshot, toClientExamSnapshot, type SnapshotExamInput } from '../../server/utils/exam-snapshot'

const exam: SnapshotExamInput = {
  shuffleQuestions: false,
  shuffleOptions: false,
  questions: [
    {
      questionId: 'q-single', order: 2, question: {
        id: 'q-single', type: 'SINGLE', body: '<p>Choose</p>', bodyText: 'Choose', explanation: 'secret explanation', points: 1,
        options: [
          { id: 's1', text: 'one', isCorrect: true, side: null, matchKey: null },
          { id: 's2', text: 'two', isCorrect: false, side: null, matchKey: null },
        ],
      },
    },
    {
      questionId: 'q-multiple', order: 3, question: {
        id: 'q-multiple', type: 'MULTIPLE', body: '<p>Choose many</p>', bodyText: 'Choose many', explanation: null, points: 2,
        options: [{ id: 'm1', text: 'three', isCorrect: true, side: null, matchKey: null }],
      },
    },
    {
      questionId: 'q-matching', order: 4, question: {
        id: 'q-matching', type: 'MATCHING', body: '<p>Match</p>', bodyText: 'Match', explanation: null, points: 1,
        options: [
          { id: 'l1', text: 'left', isCorrect: false, side: 'LEFT', matchKey: 'answer-value' },
          { id: 'r1', text: 'right', isCorrect: false, side: 'RIGHT', matchKey: 'answer-value' },
        ],
      },
    },
    {
      questionId: 'q-true-false', order: 1, question: {
        id: 'q-true-false', type: 'TRUE_FALSE', body: '<p>Statement</p>', bodyText: 'Statement', explanation: null, points: 1,
        options: [{ id: 't1', text: 'True or false', isCorrect: true, side: null, matchKey: null }],
      },
    },
  ],
}

describe('exam snapshots', () => {
  it('builds a versioned snapshot in exam order with answer keys and full content', () => {
    const snapshot = buildExamSnapshot(exam)

    expect(snapshot.version).toBe(1)
    expect(snapshot.questions.map(question => question.id)).toEqual(['q-true-false', 'q-single', 'q-multiple', 'q-matching'])
    expect(snapshot.questions[1]).toMatchObject({ body: '<p>Choose</p>', bodyText: 'Choose', explanation: 'secret explanation', points: 1 })
    expect(snapshot.questions[1].options[0]).toMatchObject({ isCorrect: true })
  })

  it('shuffles questions, regular options, and matching right-side options when enabled', () => {
    const input = {
      ...exam,
      shuffleQuestions: true,
      shuffleOptions: true,
      questions: exam.questions.map(item => ({ ...item, question: { ...item.question, options: [...item.question.options, { id: `${item.question.id}-extra`, text: 'extra', isCorrect: false, side: item.question.type === 'MATCHING' ? 'RIGHT' : null, matchKey: null }] } })),
    }
    const snapshot = buildExamSnapshot(input, () => 0)

    expect(snapshot.questions.map(question => question.id)).toEqual(['q-single', 'q-multiple', 'q-matching', 'q-true-false'])
    expect(snapshot.questions.find(question => question.id === 'q-matching')?.options.map(option => option.id)).toEqual(['l1', 'q-matching-extra', 'r1'])
  })

  it('produces a stable result when the snapshot is read again', () => {
    const snapshot = buildExamSnapshot(exam)
    expect(toClientExamSnapshot(snapshot)).toEqual(toClientExamSnapshot(snapshot))
  })

  it('uses an explicit allow-list that excludes every answer-key field and value', () => {
    const safe = toClientExamSnapshot(buildExamSnapshot(exam))
    const serialised = JSON.stringify(safe)

    expect(safe.questions).toHaveLength(4)
    expect(serialised).not.toContain('isCorrect')
    expect(serialised).not.toContain('matchKey')
    expect(serialised).not.toContain('answer-value')
    expect(serialised).not.toContain('explanation')
    expect(serialised).toContain('left')
    expect(serialised).toContain('right')
  })
})
