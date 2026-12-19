<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { createPlayerContentRenderer } from './player-content'
import { clearTrueFalseAnswer, normalizeTrueFalseAnswer, setTrueFalseAnswer, type TrueFalseAnswer } from './player-answers'
import type { ClientExamQuestion, QuestionAnswer } from './question-player'

const props = defineProps<{
  question: ClientExamQuestion
  answer: QuestionAnswer
}>()

const emit = defineEmits<{
  'update:answer': [answer: TrueFalseAnswer]
}>()

const config = useRuntimeConfig()
const content = createPlayerContentRenderer(config.public.mediaPublicUrlPrefix)
const answers = ref<TrueFalseAnswer>({})
const statementIds = computed(() => (props.question.options ?? []).map(option => option.id))
const renderedBody = computed(() => content.render(props.question.body, 'body'))
const renderedStatements = computed(() => (props.question.options ?? []).map(option => ({
  ...option,
  text: content.render(option.text, 'option'),
})))
const answeredCount = computed(() => Object.keys(answers.value).length)

watch(() => [props.answer, statementIds.value] as const, () => {
  answers.value = normalizeTrueFalseAnswer(props.answer, statementIds.value)
}, { immediate: true, deep: true })

function setAnswer(statementId: string, value: boolean) {
  if (!statementIds.value.includes(statementId)) return
  answers.value = setTrueFalseAnswer(answers.value, statementId, value, statementIds.value)
  emit('update:answer', { ...answers.value })
}

function clearAnswer(statementId: string) {
  const next = clearTrueFalseAnswer(answers.value, statementId)
  answers.value = next
  emit('update:answer', { ...next })
}
</script>

<!-- Sanitized content is rendered through the shared player renderer. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <article
    class="exam-player space-y-5"
    :aria-labelledby="`question-${question.id}`"
  >
    <div
      :id="`question-${question.id}`"
      class="rich-text-rendered text-lg"
      v-html="renderedBody"
    />

    <div class="flex items-center justify-between gap-3">
      <h2 class="text-sm font-medium text-indigo-100">
        Pernyataan
      </h2>
      <p
        class="text-sm text-indigo-100/75"
        aria-live="polite"
      >
        {{ answeredCount }} dari {{ renderedStatements.length }} pernyataan dijawab
      </p>
    </div>

    <div class="space-y-3">
      <fieldset
        v-for="(statement, index) in renderedStatements"
        :key="statement.id"
        class="rounded-xl border border-white/15 bg-white/5 p-3"
      >
        <legend class="sr-only">
          Pernyataan {{ index + 1 }}
        </legend>
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            :id="`statement-${statement.id}`"
            class="rich-text-rendered min-w-0 flex-1"
            v-html="statement.text"
          />
          <div
            class="flex shrink-0 flex-wrap items-center gap-2"
            role="group"
            :aria-labelledby="`statement-${statement.id}`"
          >
            <label class="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-3 has-[:focus-visible]:border-cyan-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan-300/50">
              <input
                class="size-4 accent-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                type="radio"
                :name="`statement-${question.id}-${statement.id}`"
                :checked="answers[statement.id] === true"
                @change="setAnswer(statement.id, true)"
              >
              Benar
            </label>
            <label class="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-white/15 px-3 has-[:focus-visible]:border-cyan-300 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-cyan-300/50">
              <input
                class="size-4 accent-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                type="radio"
                :name="`statement-${question.id}-${statement.id}`"
                :checked="answers[statement.id] === false"
                @change="setAnswer(statement.id, false)"
              >
              Salah
            </label>
            <button
              v-if="statement.id in answers"
              type="button"
              class="min-h-11 rounded-lg px-3 text-sm text-indigo-100 underline decoration-white/30 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              @click="clearAnswer(statement.id)"
            >
              Hapus
            </button>
          </div>
        </div>
      </fieldset>
    </div>
  </article>
</template>
