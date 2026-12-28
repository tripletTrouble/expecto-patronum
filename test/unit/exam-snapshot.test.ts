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
        options: [
          { id: 'm1', text: 'three', isCorrect: true, side: null, matchKey: null },
          { id: 'm2', text: 'four', isCorrect: false, side: null, matchKey: null },
        ],
      },
    },
    {
      questionId: 'q-matching', order: 4, question: {
        id: 'q-matching', type: 'MATCHING', body: '<p>Match</p>', bodyText: 'Match', explanation: null, points: 1,
        options: [
          { id: 'l1', text: 'left', isCorrect: false, side: 'LEFT', matchKey: 'answer-value' },
          { id: 'r1', text: 'right', isCorrect: false, side: 'RIGHT', matchKey: 'answer-value' },
          { id: 'l2', text: 'left two', isCorrect: false, side: 'LEFT', matchKey: 'answer-value-2' },
          { id: 'r2', text: 'right two', isCorrect: false, side: 'RIGHT', matchKey: 'answer-value-2' },
        ],
      },
    },
    {
      questionId: 'q-true-false', order: 1, question: {
        id: 'q-true-false', type: 'TRUE_FALSE', body: '<p>Statement</p>', bodyText: 'Statement', explanation: null, points: 1,
        options: [
          { id: 't1', text: 'True or false', isCorrect: true, side: null, matchKey: null },
          { id: 't2', text: 'Second statement', isCorrect: false, side: null, matchKey: null },
        ],
      },
    },
  ],
}

describe('exam snapshots', () => {
  it('uses one point for true/false and matching questions even when stored points are outdated', () => {
    const snapshot = buildExamSnapshot({
      ...exam,
      questions: exam.questions.map(item => ({
        ...item,
        question: {
          ...item.question,
          points: item.question.type === 'TRUE_FALSE' || item.question.type === 'MATCHING' ? 3 : item.question.points,
        },
      })),
    })

    expect(snapshot.questions.find(question => question.type === 'TRUE_FALSE')?.points).toBe(1)
    expect(snapshot.questions.find(question => question.type === 'MATCHING')?.points).toBe(1)
  })

  it('uses one point for complex multiple-choice questions even when stored points are outdated', () => {
    const snapshot = buildExamSnapshot({
      ...exam,
      questions: exam.questions.map(item => ({
        ...item,
        question: {
          ...item.question,
          points: item.question.type === 'MULTIPLE' ? 3 : item.question.points,
        },
      })),
    })

    expect(snapshot.questions.find(question => question.type === 'MULTIPLE')?.points).toBe(1)
  })

  it('builds a versioned snapshot in exam order with answer keys and full content', () => {
    const snapshot = buildExamSnapshot(exam)

    expect(snapshot.version).toBe(1)
    expect(snapshot.questions.map(question => question.id)).toEqual(['q-true-false', 'q-single', 'q-multiple', 'q-matching'])
    expect(snapshot.questions[1]).toMatchObject({ body: '<p>Choose</p>', bodyText: 'Choose', explanation: 'secret explanation', points: 1 })
    expect(snapshot.questions[1].options[0]).toMatchObject({ isCorrect: true })
  })

  it('preserves option rich text through the client snapshot projection', () => {
    const image = '<img src="/api/media/abcdefghijklmnopqrstuvwxyz123456.webp" alt="opsi">'
    const source: SnapshotExamInput = {
      ...exam,
      questions: exam.questions.map(item => item.question.id === 'q-single'
        ? {
            ...item,
            question: {
              ...item.question,
              options: item.question.options.map((option, index) => index === 0 ? { ...option, text: image } : option),
            },
          }
        : item),
    }

    const snapshot = buildExamSnapshot(source)
    const client = toClientExamSnapshot(snapshot)

    expect(snapshot.questions.find(question => question.id === 'q-single')?.options[0]?.text).toBe(image)
    expect(client.questions.find(question => question.id === 'q-single')?.options?.[0]?.text).toBe(image)
  })

  it('keeps stored question and option order when shuffling is disabled', () => {
    const snapshot = buildExamSnapshot(exam)
    const optionIds = (questionId: string) => snapshot.questions.find(question => question.id === questionId)?.options.map(option => option.id)

    expect(snapshot.questions.map(question => question.id)).toEqual(['q-true-false', 'q-single', 'q-multiple', 'q-matching'])
    expect(optionIds('q-single')).toEqual(['s1', 's2'])
    expect(optionIds('q-multiple')).toEqual(['m1', 'm2'])
    expect(optionIds('q-true-false')).toEqual(['t1', 't2'])
    expect(optionIds('q-matching')).toEqual(['l1', 'r1', 'l2', 'r2'])
  })

  it('shuffles questions and every question type option list when enabled', () => {
    const snapshot = buildExamSnapshot({ ...exam, shuffleQuestions: true, shuffleOptions: true }, () => 0)
    const optionIds = (questionId: string) => snapshot.questions.find(question => question.id === questionId)?.options.map(option => option.id)

    expect(snapshot.questions.map(question => question.id)).toEqual(['q-single', 'q-multiple', 'q-matching', 'q-true-false'])
    expect(optionIds('q-single')).toEqual(['s2', 's1'])
    expect(optionIds('q-multiple')).toEqual(['m2', 'm1'])
    expect(optionIds('q-true-false')).toEqual(['t2', 't1'])
    // Matching keeps LEFT items in stored order and shuffles only RIGHT items.
    expect(optionIds('q-matching')).toEqual(['l1', 'l2', 'r2', 'r1'])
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
    expect(serialised).not.toContain('answer-value-2')
    expect(serialised).not.toContain('explanation')
    expect(serialised).not.toContain('secret explanation')
    expect(serialised).toContain('left')
    expect(serialised).toContain('right')
  })
})
