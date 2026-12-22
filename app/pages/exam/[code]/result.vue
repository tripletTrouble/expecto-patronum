<script setup lang="ts">
import { getErrorStatus } from '../../../utils/get-error-status'
import { formatExamResult } from '../../../utils/exam-result'

type ExamInfo = {
  title: string
}

type CurrentUser = {
  role: 'ADMIN' | 'TEACHER' | 'STUDENT'
}

type AttemptState
  = | { status: 'IN_PROGRESS', deadlineAt: string, serverTime: string }
    | { status: 'SUBMITTED' | 'EXPIRED', participantName: string, score: number | null, maxScore: number | null, percentage: number | null }

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const requestFetch = useRequestFetch()

const { data: exam, error: examError, status: examStatus } = await useAsyncData<ExamInfo>(
  `exam-result-info-${code.value}`,
  () => requestFetch<ExamInfo>(`/api/exam/${encodeURIComponent(code.value)}`),
)
const { data: attempt, error: attemptError, status: attemptStatus } = await useAsyncData<AttemptState>(
  `exam-result-attempt-${code.value}`,
  () => requestFetch<AttemptState>(`/api/exam/${encodeURIComponent(code.value)}/attempt`),
)
const { data: currentUser } = await useAsyncData<CurrentUser | null>(
  `exam-result-user-${code.value}`,
  () => requestFetch<CurrentUser>('/api/auth/me').catch(() => null),
)

const isLoading = computed(() => examStatus.value === 'pending' || attemptStatus.value === 'pending')
const hasError = computed(() => Boolean(examError.value || attemptError.value))
const errorMessage = computed(() => {
  if (getErrorStatus(attemptError.value) === 404) return 'Hasil ujian tidak ditemukan.'
  return 'Hasil ujian gagal dimuat. Periksa koneksi lalu coba lagi.'
})
const finishedAttempt = computed(() => attempt.value?.status === 'SUBMITTED' || attempt.value?.status === 'EXPIRED' ? attempt.value : null)
const resultDisplay = computed(() => formatExamResult({
  score: finishedAttempt.value?.score ?? null,
  maxScore: finishedAttempt.value?.maxScore ?? null,
  percentage: finishedAttempt.value?.percentage ?? null,
}))
const returnPath = computed(() => currentUser.value?.role === 'STUDENT' ? '/student' : '/')

if (getErrorStatus(examError.value) === 404) {
  await navigateTo('/')
}
else if (attemptError.value && getErrorStatus(attemptError.value) === 404) {
  await navigateTo(`/exam/${encodeURIComponent(code.value)}`)
}
else if (attempt.value?.status === 'IN_PROGRESS') {
  await navigateTo(`/exam/${encodeURIComponent(code.value)}/take`)
}

useHead(() => ({ title: exam.value ? `${exam.value.title} - Hasil ujian` : 'Hasil ujian' }))
</script>

<template>
  <main class="app-shell exam-shell min-h-dvh bg-[var(--app-shell-bg)] px-4 py-6 text-[var(--app-shell-text)] sm:px-6 sm:py-10">
    <div class="mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-2xl items-center">
      <UCard
        v-if="isLoading"
        class="w-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] ring-1 ring-[var(--app-shell-border)]"
        role="status"
        aria-live="polite"
      >
        Memuat hasil ujian…
      </UCard>

      <UCard
        v-else-if="hasError || !finishedAttempt"
        class="w-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] ring-1 ring-[var(--app-shell-border)]"
        role="alert"
      >
        <UAlert
          color="error"
          variant="soft"
          :title="errorMessage"
          description="Coba muat ulang halaman ini untuk melihat hasil ujian."
        />
      </UCard>

      <UCard
        v-else
        class="w-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] ring-1 ring-[var(--app-shell-border)]"
        :ui="{ body: 'p-6 sm:p-10' }"
      >
        <p class="text-sm font-semibold uppercase tracking-[.14em] text-primary">
          Hasil ujian
        </p>
        <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          {{ exam?.title }}
        </h1>
        <p class="mt-4 text-lg text-[var(--app-shell-muted)]">
          {{ finishedAttempt.participantName }}
        </p>

        <div class="mt-8 rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-bg)] p-6 text-center">
          <p class="text-5xl font-semibold tabular-nums text-[var(--app-shell-text)] sm:text-6xl">
            Skor: {{ resultDisplay.score }}
          </p>
          <p class="mt-3 text-lg font-semibold text-primary">
            Jawaban benar: {{ resultDisplay.correctAnswers }}
          </p>
        </div>

        <UAlert
          v-if="finishedAttempt.status === 'EXPIRED'"
          class="mt-6"
          color="warning"
          variant="soft"
          title="Waktu habis"
          description="Waktu ujian habis. Jawaban yang tersimpan telah dinilai secara otomatis."
        />
        <p
          v-else
          class="mt-6 text-center text-sm text-[var(--app-shell-muted)]"
        >
          Jawaban kamu telah dikirim dan dinilai.
        </p>
        <UButton
          :to="returnPath"
          variant="outline"
          color="neutral"
          class="mt-8 w-full justify-center"
        >
          Kembali ke beranda
        </UButton>
      </UCard>
    </div>
  </main>
</template>
