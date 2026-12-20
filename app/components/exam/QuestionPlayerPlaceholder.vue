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

    <div class="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm leading-6 text-cyan-50">
      <p class="font-medium">
        Pilihan jawaban akan tersedia pada tahap berikutnya.
      </p>
      <p class="mt-1 text-cyan-50/75">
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
        class="flex items-start gap-3 rounded-xl border border-white/10 bg-white/5 p-3"
      >
        <span
          class="shrink-0 text-sm font-semibold text-cyan-200"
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
