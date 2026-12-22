import { describe, expect, it } from 'vitest'

import type { ExamSnapshot, ExamSnapshotOption, ExamSnapshotQuestion } from '../../server/utils/exam-snapshot'
import { gradeAttempt, gradeQuestion, toPercentage, type StoredAttemptAnswer } from '../../server/utils/grading'

function makeOption(id: string, overrides: Partial<ExamSnapshotOption> = {}): ExamSnapshotOption {
  return { id, text: id, isCorrect: false, side: null, matchKey: null, ...overrides }
}

function makeQuestion(
  id: string,
  type: ExamSnapshotQuestion['type'],
  points: number,
  options: ExamSnapshotOption[],
): ExamSnapshotQuestion {
  return { id, type, body: '', bodyText: '', explanation: null, points, options }
}

const single = makeQuestion('q-single', 'SINGLE', 1, [
  makeOption('s-correct', { isCorrect: true }),
  makeOption('s-wrong'),
])

const multiple = makeQuestion('q-multiple', 'MULTIPLE', 2, [
  makeOption('m1', { isCorrect: true }),
  makeOption('m2', { isCorrect: true }),
  makeOption('m3'),
])

const trueFalse = makeQuestion('q-true-false', 'TRUE_FALSE', 3, [
  makeOption('t1', { isCorrect: true }),
  makeOption('t2', { isCorrect: false }),
  makeOption('t3', { isCorrect: true }),
])

const matching = makeQuestion('q-matching', 'MATCHING', 3, [
  makeOption('l1', { side: 'LEFT', matchKey: 'a' }),
  makeOption('l2', { side: 'LEFT', matchKey: 'b' }),
  makeOption('l3', { side: 'LEFT', matchKey: 'c' }),
  makeOption('r1', { side: 'RIGHT', matchKey: 'a' }),
  makeOption('r2', { side: 'RIGHT', matchKey: 'b' }),
  makeOption('r3', { side: 'RIGHT', matchKey: 'c' }),
])

const snapshot: ExamSnapshot = { version: 1, questions: [single, multiple, trueFalse, matching] }

const correctAnswers: StoredAttemptAnswer[] = [
  { questionId: 'q-single', response: ['s-correct'] },
  { questionId: 'q-multiple', response: ['m1', 'm2'] },
  { questionId: 'q-true-false', response: { t1: true, t2: false, t3: true } },
  {
    questionId: 'q-matching',
    response: [
      { leftId: 'l1', rightId: 'r1' },
      { leftId: 'l2', rightId: 'r2' },
      { leftId: 'l3', rightId: 'r3' },
    ],
  },
]

const wrongAnswers: StoredAttemptAnswer[] = [
  { questionId: 'q-single', response: ['s-wrong'] },
  { questionId: 'q-multiple', response: ['m3'] },
  { questionId: 'q-true-false', response: { t1: false, t2: true, t3: false } },
  {
    questionId: 'q-matching',
    response: [
      { leftId: 'l1', rightId: 'r2' },
      { leftId: 'l2', rightId: 'r3' },
      { leftId: 'l3', rightId: 'r1' },
    ],
  },
]

describe('grading single choice questions', () => {
  it.each([
    { name: 'the correct option', response: ['s-correct'], score: 1 },
    { name: 'a wrong option', response: ['s-wrong'], score: 0 },
    { name: 'an empty answer', response: [], score: 0 },
    { name: 'more than one option', response: ['s-correct', 's-wrong'], score: 0 },
    { name: 'a duplicated option', response: ['s-correct', 's-correct'], score: 0 },
    { name: 'an unknown option', response: ['s-unknown'], score: 0 },
    { name: 'a bare string', response: 's-correct', score: 0 },
    { name: 'non-string ids', response: [1], score: 0 },
    { name: 'null', response: null, score: 0 },
  ])('scores $name as $score', ({ response, score }) => {
    expect(gradeQuestion(single, response)).toBe(score)
  })
})

describe('grading multiple choice questions', () => {
  it.each([
    { name: 'the exact correct set', response: ['m1', 'm2'], score: 1 },
    { name: 'the exact correct set in another order', response: ['m2', 'm1'], score: 1 },
    { name: 'only one of the correct options', response: ['m1'], score: 0 },
    { name: 'all correct options plus a wrong one', response: ['m1', 'm2', 'm3'], score: 0 },
    { name: 'only wrong options', response: ['m3'], score: 0 },
    { name: 'an empty answer', response: [], score: 0 },
    { name: 'a duplicated option', response: ['m1', 'm1', 'm2'], score: 0 },
    { name: 'an unknown option', response: ['m1', 'm2', 'm-unknown'], score: 0 },
    { name: 'a bare string', response: 'm1', score: 0 },
    { name: 'an object', response: { m1: true, m2: true }, score: 0 },
  ])('scores $name as $score', ({ response, score }) => {
    expect(gradeQuestion(multiple, response)).toBe(score)
  })
})

describe('grading true/false questions', () => {
  it.each([
    { name: 'every statement correct', response: { t1: true, t2: false, t3: true }, score: 1 },
    { name: 'every statement wrong', response: { t1: false, t2: true, t3: false }, score: 0 },
    { name: 'a partly correct answer', response: { t1: true, t2: true }, score: 0 },
    { name: 'an empty answer', response: {}, score: 0 },
    { name: 'an unknown statement', response: { unknown: true }, score: 0 },
    { name: 'a non-boolean value for one statement', response: { t1: 'true', t2: false, t3: true }, score: 0 },
    { name: 'an array', response: [true, false, true], score: 0 },
    { name: 'null', response: null, score: 0 },
  ])('scores $name as $score', ({ response, score }) => {
    expect(gradeQuestion(trueFalse, response)).toBe(score)
  })
})

describe('grading matching questions', () => {
  it.each([
    {
      name: 'every pair correct',
      response: [{ leftId: 'l1', rightId: 'r1' }, { leftId: 'l2', rightId: 'r2' }, { leftId: 'l3', rightId: 'r3' }],
      score: 1,
    },
    {
      name: 'every pair wrong',
      response: [{ leftId: 'l1', rightId: 'r2' }, { leftId: 'l2', rightId: 'r3' }, { leftId: 'l3', rightId: 'r1' }],
      score: 0,
    },
    {
      name: 'a partly correct answer',
      response: [{ leftId: 'l1', rightId: 'r1' }, { leftId: 'l2', rightId: 'r3' }],
      score: 0,
    },
    { name: 'an empty answer', response: [], score: 0 },
    {
      name: 'the same left item twice',
      response: [
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l2', rightId: 'r2' },
        { leftId: 'l3', rightId: 'r3' },
      ],
      score: 0,
    },
    {
      name: 'a repeated left item after a wrong first pair',
      response: [
        { leftId: 'l1', rightId: 'r2' },
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l2', rightId: 'r2' },
        { leftId: 'l3', rightId: 'r3' },
      ],
      score: 0,
    },
    {
      name: 'a repeated left item after an unknown right id',
      response: [
        { leftId: 'l1', rightId: 'unknown' },
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l2', rightId: 'r2' },
        { leftId: 'l3', rightId: 'r3' },
      ],
      score: 0,
    },
    {
      name: 'a repeated left item after a malformed pair',
      response: [
        { leftId: 'l1' },
        { leftId: 'l1', rightId: 'r1' },
        { leftId: 'l2', rightId: 'r2' },
        { leftId: 'l3', rightId: 'r3' },
      ],
      score: 0,
    },
    {
      name: 'unknown left and right ids',
      response: [{ leftId: 'unknown', rightId: 'r1' }, { leftId: 'l2', rightId: 'unknown' }],
      score: 0,
    },
    { name: 'malformed pairs', response: [{ leftId: 'l1' }, null, 'l1-r1', { leftId: 1, rightId: 'r1' }], score: 0 },
    { name: 'an object', response: { l1: 'r1' }, score: 0 },
    { name: 'null', response: null, score: 0 },
  ])('scores $name as $score', ({ response, score }) => {
    expect(gradeQuestion(matching, response)).toBe(score)
  })

  it('never scores below zero', () => {
    expect(gradeQuestion(matching, wrongAnswers[3]!.response)).toBe(0)
  })
})

describe('grading a whole attempt', () => {
  it('returns the score of every snapshot question and the totals', () => {
    expect(gradeAttempt(snapshot, correctAnswers)).toEqual({
      questions: [
        { questionId: 'q-single', score: 1, maxScore: 1 },
        { questionId: 'q-multiple', score: 1, maxScore: 1 },
        { questionId: 'q-true-false', score: 1, maxScore: 1 },
        { questionId: 'q-matching', score: 1, maxScore: 1 },
      ],
      score: 4,
      maxScore: 4,
    })
  })

  it('gives zero to every question when all saved answers are wrong', () => {
    expect(gradeAttempt(snapshot, wrongAnswers)).toMatchObject({ score: 0, maxScore: 4 })
  })

  it('scores every unanswered question as zero', () => {
    expect(gradeAttempt(snapshot, [])).toEqual({
      questions: [
        { questionId: 'q-single', score: 0, maxScore: 1 },
        { questionId: 'q-multiple', score: 0, maxScore: 1 },
        { questionId: 'q-true-false', score: 0, maxScore: 1 },
        { questionId: 'q-matching', score: 0, maxScore: 1 },
      ],
      score: 0,
      maxScore: 4,
    })
  })

  it('keeps partial scores and ignores answers for unknown questions', () => {
    const answers: StoredAttemptAnswer[] = [
      { questionId: 'q-single', response: ['s-correct'] },
      { questionId: 'q-true-false', response: { t1: true, t2: true } },
      { questionId: 'q-matching', response: [{ leftId: 'l1', rightId: 'r1' }] },
      { questionId: 'q-unknown', response: ['anything'] },
    ]

    expect(gradeAttempt(snapshot, answers)).toMatchObject({ score: 1, maxScore: 4 })
  })

  it('uses the last saved response when a question appears more than once', () => {
    const answers: StoredAttemptAnswer[] = [
      { questionId: 'q-single', response: ['s-wrong'] },
      { questionId: 'q-single', response: ['s-correct'] },
    ]

    expect(gradeAttempt(snapshot, answers).questions[0]).toEqual({ questionId: 'q-single', score: 1, maxScore: 1 })
  })

  it('returns scores only, without answer-key fields or stored responses', () => {
    const serialised = JSON.stringify(gradeAttempt(snapshot, correctAnswers))

    expect(serialised).not.toContain('isCorrect')
    expect(serialised).not.toContain('matchKey')
    expect(serialised).not.toContain('s-correct')
    expect(serialised).not.toContain('leftId')
    expect(serialised).not.toContain('rightId')
  })
})

describe('converting a score to a percentage', () => {
  it.each([
    { name: 'a zero maximum', score: 0, maxScore: 0, percentage: 0 },
    { name: 'a positive score with a zero maximum', score: 5, maxScore: 0, percentage: 0 },
    { name: 'a negative maximum', score: 5, maxScore: -10, percentage: 0 },
    { name: 'a zero score', score: 0, maxScore: 10, percentage: 0 },
    { name: 'a perfect score', score: 10, maxScore: 10, percentage: 100 },
    { name: 'a score of seven out of ten', score: 7, maxScore: 10, percentage: 70 },
    { name: 'a third rounded down', score: 1, maxScore: 3, percentage: 33 },
    { name: 'two thirds rounded up', score: 2, maxScore: 3, percentage: 67 },
    { name: 'a half rounded up', score: 1, maxScore: 8, percentage: 13 },
    { name: 'five out of eight', score: 5, maxScore: 8, percentage: 63 },
    { name: 'a score above the maximum', score: 11, maxScore: 10, percentage: 100 },
    { name: 'a negative score', score: -1, maxScore: 10, percentage: 0 },
  ])('converts $name to $percentage', ({ score, maxScore, percentage }) => {
    expect(toPercentage(score, maxScore)).toBe(percentage)
  })
})
