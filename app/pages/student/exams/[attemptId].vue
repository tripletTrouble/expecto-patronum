<script setup lang="ts">
import 'katex/dist/katex.min.css'

import { createSanitizer } from '#shared/question-validation'
import { renderRichText } from '../../../utils/rich-text-renderer'

definePageMeta({ layout: 'dashboard', middleware: 'student' })

type ResultQuestion = {
  questionId: string
  questionBody: string
  studentAnswer: string[]
  studentAnswerCorrect: boolean[]
  answerKey: string[]
  score: number
  maxScore: number
}

type ResultResponse = {
  exam: { id: string, title: string }
  result: {
    id: string
    participantName: string
    status: 'SUBMITTED' | 'EXPIRED'
    score: number | null
    maxScore: number | null
    percentage: number | null
    predicate: 'Kurang' | 'Memadai' | 'Baik' | 'Istimewa' | null
    startedAt: string
    finishedAt: string
    questions: ResultQuestion[]
  }
}

const route = useRoute()
const attemptId = String(route.params.attemptId)
const result = ref<ResultResponse | null>(null)
const isLoading = ref(true)
const errorMessage = ref('')
const config = useRuntimeConfig()
const sanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
const serverDateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})
const clientDateFormatter = ref<Intl.DateTimeFormat | null>(null)

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function statusLabel(status: ResultResponse['result']['status']) {
  return status === 'EXPIRED' ? 'Waktu habis' : 'Dikirim'
}

function scoreLabel() {
  const attempt = result.value?.result
  if (!attempt || attempt.score === null || attempt.maxScore === null) return 'Belum dinilai'
  const percentage = attempt.percentage === null ? '' : ` (${attempt.percentage}%)`
  return `${attempt.score} dari ${attempt.maxScore}${percentage}`
}

function formatDate(value: string) {
  return (clientDateFormatter.value ?? serverDateFormatter).format(new Date(value))
}

function renderBody(value: string) {
  return renderRichText(sanitizer.body(value))
}

function renderAnswer(value: string) {
  return renderRichText(sanitizer.option(value))
}

function answerClass(question: ResultQuestion, answerIndex: number) {
  const isCorrect = question.studentAnswerCorrect[answerIndex]
  if (isCorrect === true) return 'text-success'
  if (isCorrect === false) return 'text-error'
  return question.score >= question.maxScore ? 'text-success' : 'text-error'
}

async function loadResult() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    result.value = await useRequestFetch()<ResultResponse>(`/api/student/exams/${encodeURIComponent(attemptId)}`)
  }
  catch (error: unknown) {
    errorMessage.value = messageFrom(error, 'Detail hasil ujian belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

useHead(() => ({ title: result.value ? `${result.value.exam.title} - Pembahasan ujian` : 'Pembahasan ujian' }))

onMounted(() => {
  clientDateFormatter.value = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
})

await loadResult()
</script>

<!-- The API returns sanitized question and option HTML from the immutable attempt snapshot. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <div class="space-y-6 p-4 sm:p-6">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <NuxtLink
          to="/student/exams"
          class="text-sm text-primary hover:underline"
        >
          Kembali ke daftar ujian
        </NuxtLink>
        <h1 class="mt-2 text-2xl font-semibold text-highlighted">
          Pembahasan ujian
        </h1>
        <p class="mt-1 text-sm text-muted">
          {{ result?.exam.title ?? 'Ujian' }}
        </p>
      </div>
      <UBadge
        v-if="result"
        :color="result.result.status === 'EXPIRED' ? 'warning' : 'success'"
        variant="subtle"
      >
        {{ statusLabel(result.result.status) }}
      </UBadge>
    </div>

    <UAlert
      v-if="isLoading"
      description="Memuat detail hasil ujian..."
      role="status"
    />

    <UAlert
      v-else-if="errorMessage"
      color="error"
      variant="subtle"
      title="Detail hasil tidak tersedia"
      :description="errorMessage"
    >
      <template #actions>
        <UButton
          size="sm"
          color="error"
          variant="outline"
          @click="loadResult"
        >
          Coba lagi
        </UButton>
      </template>
    </UAlert>

    <template v-else-if="result">
      <UCard>
        <div class="grid gap-4 sm:grid-cols-4">
          <div>
            <p class="text-sm text-muted">
              Skor
            </p>
            <p class="mt-1 text-lg font-semibold text-highlighted">
              {{ scoreLabel() }}
            </p>
          </div>
          <div>
            <p class="text-sm text-muted">
              Predikat
            </p>
            <p class="mt-1 text-sm font-medium text-highlighted">
              {{ result.result.predicate ?? 'Belum dinilai' }}
            </p>
          </div>
          <div>
            <p class="text-sm text-muted">
              Mulai
            </p>
            <p class="mt-1 text-sm font-medium text-highlighted">
              {{ formatDate(result.result.startedAt) }}
            </p>
          </div>
          <div>
            <p class="text-sm text-muted">
              Selesai
            </p>
            <p class="mt-1 text-sm font-medium text-highlighted">
              {{ formatDate(result.result.finishedAt) }}
            </p>
          </div>
        </div>
      </UCard>

      <div class="overflow-x-auto rounded-xl border border-default">
        <table class="min-w-[720px] divide-y divide-default text-sm">
          <caption class="sr-only">
            Rincian jawaban dan kunci jawaban
          </caption>
          <thead class="bg-elevated text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th
                scope="col"
                class="w-1/3 px-4 py-3 font-medium"
              >
                Soal
              </th>
              <th
                scope="col"
                class="w-1/3 px-4 py-3 font-medium"
              >
                Jawaban kamu
              </th>
              <th
                scope="col"
                class="w-1/3 px-4 py-3 font-medium"
              >
                Jawaban benar
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default bg-default">
            <tr
              v-for="(question, index) in result.result.questions"
              :key="question.questionId"
              class="align-top"
            >
              <td class="px-4 py-4">
                <p class="mb-2 text-xs font-semibold text-primary">
                  Soal {{ index + 1 }}
                </p>
                <div
                  class="rich-text-rendered"
                  v-html="renderBody(question.questionBody)"
                />
                <p class="mt-3 text-xs text-muted">
                  Nilai: {{ question.score }} dari {{ question.maxScore }}
                </p>
              </td>
              <td class="px-4 py-4">
                <ul class="space-y-2">
                  <li
                    v-for="(answer, answerIndex) in question.studentAnswer"
                    :key="`${question.questionId}-student-${answerIndex}`"
                    class="rich-text-rendered"
                    :class="answerClass(question, answerIndex)"
                    v-html="renderAnswer(answer)"
                  />
                </ul>
              </td>
              <td class="px-4 py-4">
                <ul class="space-y-2">
                  <li
                    v-for="(answer, answerIndex) in question.answerKey"
                    :key="`${question.questionId}-key-${answerIndex}`"
                    class="rich-text-rendered"
                    v-html="renderAnswer(answer)"
                  />
                </ul>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </div>
</template>
