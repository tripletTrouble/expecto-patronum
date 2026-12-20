<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { createPlayerContentRenderer } from './player-content'
import { normalizeSingleAnswer, selectSingleAnswer } from './player-answers'
import { optionLabel } from '../teacher/questions/question-editor-utils'
import type { ClientExamQuestion, QuestionAnswer } from './question-player'

const props = defineProps<{
  question: ClientExamQuestion
  answer: QuestionAnswer
}>()

const emit = defineEmits<{
  'update:answer': [answer: string[]]
}>()

const config = useRuntimeConfig()
const content = createPlayerContentRenderer(config.public.mediaPublicUrlPrefix)
const selectedId = ref<string | null>(null)
const optionIds = computed(() => (props.question.options ?? []).map(option => option.id))
const renderedBody = computed(() => content.render(props.question.body, 'body'))
const renderedOptions = computed(() => (props.question.options ?? []).map(option => ({
  ...option,
  text: content.render(option.text, 'option'),
})))

watch(() => [props.answer, optionIds.value] as const, () => {
  selectedId.value = normalizeSingleAnswer(props.answer, optionIds.value)
}, { immediate: true, deep: true })

function selectOption(id: string) {
  if (!optionIds.value.includes(id)) return
  const next = selectSingleAnswer(id, optionIds.value)
  selectedId.value = next[0] ?? null
  emit('update:answer', next)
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

    <fieldset class="space-y-2">
      <legend class="mb-2 text-sm font-medium text-[var(--app-shell-text)]">
        Pilihan jawaban
      </legend>
      <label
        v-for="(option, index) in renderedOptions"
        :key="option.id"
        class="exam-player__choice flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3 transition hover:border-primary has-[:focus-visible]:border-primary has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/50"
        :class="{ 'border-primary bg-primary/10': selectedId === option.id }"
      >
        <input
          class="peer sr-only"
          type="radio"
          :name="`question-${question.id}`"
          :value="option.id"
          :checked="selectedId === option.id"
          @change="selectOption(option.id)"
        >
        <span
          class="mt-1 grid size-5 shrink-0 place-items-center rounded-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary"
          :class="selectedId === option.id ? 'border-primary bg-primary' : ''"
          aria-hidden="true"
        >
          <span
            v-if="selectedId === option.id"
            class="size-2 rounded-full bg-white"
          />
        </span>
        <span
          class="shrink-0 text-sm font-semibold text-[var(--app-shell-text)]"
          aria-hidden="true"
        >{{ optionLabel(index) }}</span>
        <span
          class="rich-text-rendered min-w-0 flex-1"
          v-html="option.text"
        />
      </label>
    </fieldset>
  </article>
</template>
