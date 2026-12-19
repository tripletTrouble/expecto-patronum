import type { Component } from 'vue'
import MatchingPlayer from './MatchingPlayer.vue'
import MultipleChoicePlayer from './MultipleChoicePlayer.vue'
import SingleChoicePlayer from './SingleChoicePlayer.vue'
import TrueFalsePlayer from './TrueFalsePlayer.vue'

export type ExamQuestionType = 'SINGLE' | 'MULTIPLE' | 'TRUE_FALSE' | 'MATCHING'

export type ClientExamQuestionOption = {
  id: string
  text: string
  side?: string | null
}

export type ClientExamQuestion = {
  id: string
  type: ExamQuestionType | string
  body: string
  options?: ClientExamQuestionOption[]
}

export type QuestionAnswer = unknown

export type QuestionPlayerProps = {
  question: ClientExamQuestion
  answer: QuestionAnswer
}

export const questionPlayerMap: Record<ExamQuestionType, Component> = {
  SINGLE: SingleChoicePlayer,
  MULTIPLE: MultipleChoicePlayer,
  TRUE_FALSE: TrueFalsePlayer,
  MATCHING: MatchingPlayer,
}
