<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createPlayerContentRenderer } from './player-content'
import { calculateMatchingLines, connectMatchingPair, normalizeMatchingPairs, removeMatchingPair, type MatchingPair } from './matching-pairs'
import { optionLabel } from '../teacher/questions/question-editor-utils'
import type { ClientExamQuestion, QuestionAnswer } from './question-player'

const props = defineProps<{
  question: ClientExamQuestion
  answer: QuestionAnswer
}>()

const emit = defineEmits<{
  'update:answer': [answer: MatchingPair[]]
}>()

const config = useRuntimeConfig()
const content = createPlayerContentRenderer(config.public.mediaPublicUrlPrefix)
const pairs = ref<MatchingPair[]>([])
const selectedLeftId = ref<string | null>(null)
const board = ref<HTMLElement | null>(null)
const leftElements = new Map<string, HTMLElement>()
const rightElements = new Map<string, HTMLElement>()
const lines = ref<Array<{ x1: number, y1: number, x2: number, y2: number }>>([])
const canDrawLines = ref(false)
let boardResizeObserver: ResizeObserver | null = null
const leftOptions = computed(() => (props.question.options ?? []).filter(option => option.side === 'LEFT'))
const rightOptions = computed(() => (props.question.options ?? []).filter(option => option.side === 'RIGHT'))
const leftIds = computed(() => leftOptions.value.map(option => option.id))
const rightIds = computed(() => rightOptions.value.map(option => option.id))
const renderedBody = computed(() => content.render(props.question.body, 'body'))
const renderedLeft = computed(() => leftOptions.value.map(option => ({ ...option, text: content.render(option.text, 'option') })))
const renderedRight = computed(() => rightOptions.value.map(option => ({ ...option, text: content.render(option.text, 'option') })))
const connectionDescriptions = computed(() => pairs.value.map((pair) => {
  const leftIndex = leftIds.value.indexOf(pair.leftId) + 1
  const rightIndex = rightIds.value.indexOf(pair.rightId) + 1
  return `Kiri ${leftIndex} terhubung dengan kanan ${rightIndex}`
}))

watch(() => [props.answer, leftIds.value, rightIds.value] as const, () => {
  pairs.value = normalizeMatchingPairs(props.answer, leftIds.value, rightIds.value)
  selectedLeftId.value = null
  void redrawLines()
}, { immediate: true, deep: true })
watch([pairs, canDrawLines], () => {
  void redrawLines()
}, { deep: true })

function setElement(side: 'left' | 'right', id: string, element: unknown) {
  const elements = side === 'left' ? leftElements : rightElements
  if (element instanceof HTMLElement) elements.set(id, element)
  else elements.delete(id)
}

function pairForLeft(id: string) {
  return pairs.value.find(pair => pair.leftId === id)
}

function pairForRight(id: string) {
  return pairs.value.find(pair => pair.rightId === id)
}

function chooseLeft(id: string) {
  if (pairForLeft(id)) {
    updatePairs(removeMatchingPair(pairs.value, id, leftIds.value, rightIds.value))
    selectedLeftId.value = null
    return
  }
  selectedLeftId.value = selectedLeftId.value === id ? null : id
}

function chooseRight(id: string) {
  if (selectedLeftId.value) {
    updatePairs(connectMatchingPair(pairs.value, selectedLeftId.value, id, leftIds.value, rightIds.value))
    selectedLeftId.value = null
    return
  }
  if (pairForRight(id)) updatePairs(removeMatchingPair(pairs.value, id, leftIds.value, rightIds.value))
}

function updatePairs(next: MatchingPair[]) {
  pairs.value = next
  emit('update:answer', [...next])
  void redrawLines()
}

function clearAll() {
  selectedLeftId.value = null
  updatePairs([])
}

function updateLineMode() {
  canDrawLines.value = typeof window !== 'undefined' && window.innerWidth >= 640
  void redrawLines()
}

async function redrawLines() {
  await nextTick()
  if (!canDrawLines.value || !board.value) {
    lines.value = []
    return
  }
  const boardRect = board.value.getBoundingClientRect()
  lines.value = calculateMatchingLines(
    pairs.value,
    boardRect,
    id => leftElements.get(id)?.getBoundingClientRect(),
    id => rightElements.get(id)?.getBoundingClientRect(),
  )
}

function handleContentLoad() {
  void redrawLines()
}

onMounted(() => {
  updateLineMode()
  window.addEventListener('resize', updateLineMode)
  window.addEventListener('orientationchange', updateLineMode)
  window.addEventListener('scroll', handleContentLoad, true)
  board.value?.addEventListener('load', handleContentLoad, true)
  if (typeof ResizeObserver !== 'undefined' && board.value) {
    boardResizeObserver = new ResizeObserver(handleContentLoad)
    boardResizeObserver.observe(board.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateLineMode)
  window.removeEventListener('orientationchange', updateLineMode)
  window.removeEventListener('scroll', handleContentLoad, true)
  board.value?.removeEventListener('load', handleContentLoad, true)
  boardResizeObserver?.disconnect()
  boardResizeObserver = null
})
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
        Pasangkan jawaban
      </h2>
      <button
        v-if="pairs.length"
        type="button"
        class="min-h-11 rounded-lg px-3 text-sm font-medium text-[var(--app-shell-text)] underline decoration-[var(--app-shell-border)] underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        @click="clearAll"
      >
        Hapus semua
      </button>
    </div>

    <div
      ref="board"
      class="relative grid min-w-0 grid-cols-2 gap-3 sm:gap-12"
    >
      <svg
        v-if="canDrawLines"
        class="pointer-events-none absolute inset-0 z-10 size-full overflow-visible"
        aria-hidden="true"
      >
        <line
          v-for="line in lines"
          :key="`${line.x1}-${line.y1}-${line.x2}-${line.y2}`"
          :x1="line.x1"
          :y1="line.y1"
          :x2="line.x2"
          :y2="line.y2"
          stroke="currentColor"
          stroke-width="3"
          class="text-primary"
        />
      </svg>

      <div class="min-w-0 space-y-2">
        <h3 class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
          Kolom kiri
        </h3>
        <button
          v-for="(option, index) in renderedLeft"
          :key="option.id"
          :ref="element => setElement('left', option.id, element)"
          type="button"
          class="relative z-20 flex min-h-14 w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3 text-left transition hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          :class="{ 'border-primary bg-primary/10': selectedLeftId === option.id, 'ring-2 ring-primary/50': pairForLeft(option.id) }"
          :aria-pressed="selectedLeftId === option.id"
          :aria-labelledby="`matching-left-${question.id}-${option.id}`"
          :aria-describedby="`matching-left-state-${question.id}-${option.id}`"
          @click="chooseLeft(option.id)"
        >
          <span
            class="shrink-0 text-sm font-semibold text-[var(--app-shell-text)]"
            aria-hidden="true"
          >{{ optionLabel(index) }}</span>
          <span
            :id="`matching-left-${question.id}-${option.id}`"
            class="rich-text-rendered min-w-0 flex-1"
            v-html="option.text"
          />
          <span
            :id="`matching-left-state-${question.id}-${option.id}`"
            class="sr-only"
          >{{ pairForLeft(option.id) ? 'Sudah dipasangkan' : 'Belum dipasangkan' }}</span>
        </button>
      </div>

      <div class="min-w-0 space-y-2">
        <h3 class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
          Kolom kanan
        </h3>
        <button
          v-for="(option, index) in renderedRight"
          :key="option.id"
          :ref="element => setElement('right', option.id, element)"
          type="button"
          class="relative z-20 flex min-h-14 w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3 text-left transition hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          :class="{ 'ring-2 ring-primary/50': pairForRight(option.id) }"
          :aria-pressed="Boolean(pairForRight(option.id))"
          :aria-labelledby="`matching-right-${question.id}-${option.id}`"
          :aria-describedby="`matching-right-state-${question.id}-${option.id}`"
          @click="chooseRight(option.id)"
        >
          <span
            class="shrink-0 text-sm font-semibold text-[var(--app-shell-text)]"
            aria-hidden="true"
          >{{ optionLabel(index) }}</span>
          <span
            :id="`matching-right-${question.id}-${option.id}`"
            class="rich-text-rendered min-w-0 flex-1"
            v-html="option.text"
          />
          <span
            :id="`matching-right-state-${question.id}-${option.id}`"
            class="sr-only"
          >{{ pairForRight(option.id) ? 'Sudah dipasangkan' : 'Belum dipasangkan' }}</span>
        </button>
      </div>
    </div>

    <div
      v-if="!canDrawLines"
      class="rounded-xl border border-primary/30 bg-primary/10 p-3"
      aria-label="Daftar pasangan"
    >
      <p class="text-sm font-medium text-primary">
        Pasangan saat ini
      </p>
      <ul
        v-if="pairs.length"
        class="mt-2 space-y-1 text-sm text-[var(--app-shell-text)]"
      >
        <li
          v-for="pair in pairs"
          :key="`${pair.leftId}-${pair.rightId}`"
        >
          Kiri {{ leftIds.indexOf(pair.leftId) + 1 }} ↔ Kanan {{ rightIds.indexOf(pair.rightId) + 1 }}
        </li>
      </ul>
      <p
        v-else
        class="mt-2 text-sm text-[var(--app-shell-muted)]"
      >
        Belum ada pasangan.
      </p>
    </div>

    <div
      class="sr-only"
      aria-live="polite"
    >
      <p v-if="!canDrawLines">
        {{ pairs.length ? connectionDescriptions.join('. ') : 'Belum ada pasangan.' }}
      </p>
      <p v-else>
        {{ pairs.length ? connectionDescriptions.join('. ') : 'Belum ada pasangan.' }}
      </p>
    </div>
  </article>
</template>
