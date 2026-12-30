<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { createPlayerContentRenderer } from './player-content'
import { normalizeTrueFalseAnswer, setTrueFalseAnswer, type TrueFalseAnswer } from './player-answers'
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
      <h2 class="text-sm font-medium text-[var(--app-shell-text)]">
        Pernyataan
      </h2>
      <p
        class="text-sm text-[var(--app-shell-muted)]"
        aria-live="polite"
      >
        {{ answeredCount }} dari {{ renderedStatements.length }} pernyataan dijawab
      </p>
    </div>

    <div class="overflow-x-auto rounded-xl border border-[var(--app-shell-border)]">
      <table class="w-full table-fixed border-collapse text-left">
        <thead class="bg-[var(--app-shell-bg)] text-sm font-medium text-[var(--app-shell-text)]">
          <tr>
            <th
              scope="col"
              class="p-3"
            >
              Pernyataan
            </th>
            <th
              scope="col"
              class="w-20 p-2 text-center sm:w-24 sm:p-3"
            >
              Benar
            </th>
            <th
              scope="col"
              class="w-20 p-2 text-center sm:w-24 sm:p-3"
            >
              Salah
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(statement, index) in renderedStatements"
            :key="statement.id"
            class="border-t border-[var(--app-shell-border)] align-middle"
          >
            <th
              :id="`statement-${statement.id}`"
              scope="row"
              class="rich-text-rendered p-3 text-left text-sm font-normal"
              v-html="statement.text"
            />
            <td class="p-2 sm:p-3">
              <label class="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--app-shell-border)] px-2 has-[:focus-visible]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/50">
                <input
                  class="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  type="radio"
                  :name="`statement-${question.id}-${statement.id}`"
                  :aria-label="`Pernyataan ${index + 1}: Benar`"
                  :checked="answers[statement.id] === true"
                  @change="setAnswer(statement.id, true)"
                >
                <svg
                  v-if="answers[statement.id] === true"
                  class="size-4 shrink-0 text-primary"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="m4 10 4 4 8-8"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2.5"
                  />
                </svg>
              </label>
            </td>
            <td class="p-2 sm:p-3">
              <label class="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--app-shell-border)] px-2 has-[:focus-visible]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/50">
                <input
                  class="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  type="radio"
                  :name="`statement-${question.id}-${statement.id}`"
                  :aria-label="`Pernyataan ${index + 1}: Salah`"
                  :checked="answers[statement.id] === false"
                  @change="setAnswer(statement.id, false)"
                >
                <svg
                  v-if="answers[statement.id] === false"
                  class="size-4 shrink-0 text-primary"
                  viewBox="0 0 20 20"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="m4 10 4 4 8-8"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2.5"
                  />
                </svg>
              </label>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </article>
</template>
