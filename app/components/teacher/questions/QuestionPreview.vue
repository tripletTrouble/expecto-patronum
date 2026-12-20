<script setup lang="ts">
import 'katex/dist/katex.min.css'
import { computed } from 'vue'

import { createSanitizer } from '#shared/question-validation'
import { renderRichText } from '../../../utils/rich-text-renderer'
import { optionLabel } from './question-editor-utils'
import type { EditableQuestionType, QuestionOptionInput } from './question-editor-utils'

type PreviewOption = Omit<QuestionOptionInput, 'side' | 'matchKey'> & {
  id?: string
  side?: string | null
  matchKey?: string | null
}

export type PreviewQuestion = {
  type: EditableQuestionType
  body: string
  explanation?: string | null
  options: PreviewOption[]
}

const props = withDefaults(defineProps<{
  question: PreviewQuestion
  teacherMode?: boolean
}>(), {
  teacherMode: false,
})

const config = useRuntimeConfig()
const sanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
const sanitizedBody = computed(() => renderRichText(sanitizer.body(props.question.body)))
const sanitizedExplanation = computed(() => props.question.explanation?.trim() ?? '')
const sanitizedOptions = computed(() => props.question.options.map(option => ({
  ...option,
  text: renderRichText(sanitizer.option(option.text)),
})))
const matchingLeftOptions = computed(() => sanitizedOptions.value.filter(option => option.side === 'LEFT'))
const matchingRightOptions = computed(() => sanitizedOptions.value.filter(option => option.side === 'RIGHT'))
const matchingPairs = computed(() => matchingLeftOptions.value
  .map((left, index) => ({
    left,
    right: matchingRightOptions.value.find(option => option.matchKey === left.matchKey),
    index,
  })))

function optionKey(option: PreviewOption, index: number) {
  return option.id ?? `${option.matchKey ?? 'option'}-${index}`
}

function answerLabel(option: PreviewOption) {
  if (props.question.type === 'TRUE_FALSE') return option.isCorrect ? 'Benar' : 'Salah'
  return option.isCorrect ? 'Jawaban benar' : ''
}
</script>

<!-- The shared sanitizer runs immediately before each rich-text HTML injection. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <article class="app-shell question-preview space-y-5">
    <div
      class="question-preview__body rich-text-rendered"
      v-html="sanitizedBody"
    />

    <div
      v-if="question.type === 'MATCHING'"
      class="space-y-3"
    >
      <h2 class="text-sm font-medium text-[var(--app-shell-muted)]">
        Pasangkan jawaban
      </h2>
      <div
        v-if="teacherMode"
        class="grid gap-3 sm:grid-cols-2"
      >
        <div
          v-for="pair in matchingPairs"
          :key="pair.left.matchKey ?? pair.index"
          class="question-preview__matching-row rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
        >
          <div class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
            <div
              class="rich-text-rendered min-w-0"
              v-html="pair.left.text"
            />
            <span
              class="hidden text-[var(--app-shell-muted)] sm:block"
              aria-hidden="true"
            >→</span>
            <div
              v-if="pair.right"
              class="rich-text-rendered min-w-0"
              v-html="pair.right.text"
            />
          </div>
          <p class="mt-2 text-xs font-medium text-emerald-300">
            Pasangan benar
          </p>
        </div>
      </div>
      <div
        v-else
        class="grid gap-4 sm:grid-cols-2"
      >
        <div class="space-y-2">
          <h3 class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
            Kolom kiri
          </h3>
          <div
            v-for="(option, index) in matchingLeftOptions"
            :key="`left-${index}`"
            class="question-preview__matching-row rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
          >
            <div
              class="rich-text-rendered"
              v-html="option.text"
            />
          </div>
        </div>
        <div class="space-y-2">
          <h3 class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
            Kolom kanan
          </h3>
          <div
            v-for="(option, index) in matchingRightOptions"
            :key="`right-${index}`"
            class="question-preview__matching-row rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
          >
            <div
              class="rich-text-rendered"
              v-html="option.text"
            />
          </div>
        </div>
      </div>
    </div>

    <div
      v-else
      class="space-y-3"
    >
      <h2 class="text-sm font-medium text-[var(--app-shell-muted)]">
        {{ question.type === 'TRUE_FALSE' ? 'Pernyataan' : 'Pilihan jawaban' }}
      </h2>
      <ol class="question-preview__options space-y-2">
        <li
          v-for="(option, index) in sanitizedOptions"
          :key="optionKey(option, index)"
          class="question-preview__option rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
          :class="{ 'question-preview__option--correct': teacherMode && option.isCorrect }"
        >
          <div class="flex items-start gap-3">
            <span
              class="question-preview__option-number shrink-0"
              aria-hidden="true"
            >
              {{ optionLabel(index) }}
            </span>
            <div
              class="rich-text-rendered min-w-0 flex-1"
              v-html="option.text"
            />
            <span
              v-if="teacherMode && answerLabel(option)"
              class="shrink-0 text-xs font-medium text-emerald-300"
            >
              {{ answerLabel(option) }}
            </span>
          </div>
        </li>
      </ol>
    </div>

    <div
      v-if="teacherMode && sanitizedExplanation"
      class="question-preview__explanation rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
    >
      <h2 class="text-sm font-medium text-primary">
        Penjelasan
      </h2>
      <p class="mt-1 whitespace-pre-wrap text-sm text-[var(--app-shell-text)]">
        {{ sanitizedExplanation }}
      </p>
    </div>
  </article>
</template>
