<script setup lang="ts">
import { createSanitizer } from '#shared/question-validation'
import { computed } from 'vue'
import { renderRichText } from '../../utils/rich-text-renderer'
import { optionLabel } from '../teacher/questions/question-editor-utils'
import type { ClientExamQuestion, QuestionAnswer } from './question-player'

const props = defineProps<{
  question: ClientExamQuestion
  answer: QuestionAnswer
}>()

const _emit = defineEmits<{
  'update:answer': [answer: QuestionAnswer]
}>()

const config = useRuntimeConfig()
const sanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
const renderedBody = computed(() => renderRichText(sanitizer.body(props.question.body)))
const renderedOptions = computed(() => (props.question.options ?? []).map(option => ({
  ...option,
  text: renderRichText(sanitizer.option(option.text)),
})))
</script>

<!-- The shared sanitizer runs immediately before each rich-text HTML injection. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <article
    class="space-y-5"
    :aria-labelledby="`question-${question.id}`"
  >
    <div
      :id="`question-${question.id}`"
      class="rich-text-rendered text-lg"
      v-html="renderedBody"
    />

    <div class="rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 text-sm leading-6 text-[var(--app-shell-text)]">
      <p class="font-medium text-primary">
        Pilihan jawaban akan tersedia pada tahap berikutnya.
      </p>
      <p class="mt-1 text-[var(--app-shell-muted)]">
        Jawaban tersimpan dari percobaan ini tetap ditampilkan sebagai status navigasi.
      </p>
    </div>

    <ol
      v-if="renderedOptions.length"
      class="space-y-2"
      aria-label="Pilihan jawaban"
    >
      <li
        v-for="(option, index) in renderedOptions"
        :key="option.id"
        class="flex items-start gap-3 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
      >
        <span
          class="shrink-0 text-sm font-semibold text-[var(--app-shell-text)]"
          aria-hidden="true"
        >{{ optionLabel(index) }}</span>
        <div
          class="rich-text-rendered min-w-0"
          v-html="option.text"
        />
      </li>
    </ol>
  </article>
</template>
