import type { Component } from 'vue'
import QuestionPlayerPlaceholder from './QuestionPlayerPlaceholder.vue'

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
  SINGLE: QuestionPlayerPlaceholder,
  MULTIPLE: QuestionPlayerPlaceholder,
  TRUE_FALSE: QuestionPlayerPlaceholder,
  MATCHING: QuestionPlayerPlaceholder,
}
