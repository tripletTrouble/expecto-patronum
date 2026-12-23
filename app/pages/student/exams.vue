<script setup lang="ts">
import { formatExamAttemptLabel } from '../../utils/exam-result'

definePageMeta({ layout: 'dashboard', middleware: 'student' })

useHead({ title: 'Ujian siswa - Expecto Patronum' })

type StudentAttempt = {
  id: string
  exam: { title: string, code: string }
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED'
  score: number | null
  maxScore: number | null
  percentage: number | null
  startedAt: string
  deadlineAt: string
  isExpired: boolean
  action: 'CONTINUE' | 'RESULT'
}

const route = useRoute()
const isDetailRoute = computed(() => Boolean(route.params.attemptId))
const code = ref('')
const errorMessage = ref('')
const isLoading = ref(true)
const attempts = ref<StudentAttempt[]>([])
const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function statusLabel(attempt: StudentAttempt) {
  if (attempt.isExpired) return 'Waktu habis'
  if (attempt.status === 'IN_PROGRESS') return 'Sedang dikerjakan'
  if (attempt.status === 'EXPIRED') return 'Selesai karena waktu habis'
  return 'Selesai dinilai'
}

function isFinished(attempt: StudentAttempt) {
  return attempt.action === 'RESULT'
}

function statusColor(attempt: StudentAttempt) {
  return attempt.action === 'RESULT' ? 'success' : 'warning'
}

function scoreLabel(attempt: StudentAttempt) {
  return formatExamAttemptLabel(attempt)
}

function examPath(attempt: StudentAttempt) {
  if (attempt.action === 'CONTINUE') return `/exam/${encodeURIComponent(attempt.exam.code)}/take`
  return `/student/exams/${encodeURIComponent(attempt.id)}`
}

async function loadAttempts() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    const result = await useRequestFetch()<{ data: StudentAttempt[] }>('/api/student/exams')
    attempts.value = result.data
  }
  catch (error: unknown) {
    errorMessage.value = messageFrom(error, 'Daftar ujian belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

async function openExam() {
  const normalizedCode = code.value.trim().toUpperCase()
  if (!normalizedCode) {
    errorMessage.value = 'Kode ujian wajib diisi.'
    return
  }
  errorMessage.value = ''
  await navigateTo(`/exam/${encodeURIComponent(normalizedCode)}`)
}

watch(isDetailRoute, (isDetail) => {
  if (!isDetail) void loadAttempts()
})

if (!isDetailRoute.value) await loadAttempts()
</script>

<template>
  <NuxtPage v-if="isDetailRoute" />
  <div
    v-else
    class="space-y-6 p-4 sm:p-6"
  >
    <div>
      <h1 class="text-2xl font-semibold text-highlighted">
        Ujian
      </h1>
      <p class="mt-1 text-sm text-muted">
        Masukkan kode ujian atau buka ujian yang pernah kamu ikuti.
      </p>
    </div>

    <UCard>
      <form
        class="flex flex-col gap-3 sm:flex-row sm:items-end"
        @submit.prevent="openExam"
      >
        <UFormField
          label="Kode ujian"
          name="exam-code"
          class="min-w-0 flex-1"
        >
          <UInput
            v-model="code"
            name="exam-code"
            placeholder="Contoh ABCD2345"
            autocomplete="off"
            class="w-full"
            size="lg"
          />
        </UFormField>
        <UButton
          type="submit"
          icon="i-lucide-arrow-up-right"
          size="lg"
          class="justify-center"
        >
          Buka ujian
        </UButton>
      </form>
    </UCard>

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="subtle"
      :description="errorMessage"
    />

    <div
      v-if="isLoading"
      class="grid gap-3"
    >
      <USkeleton
        v-for="item in 3"
        :key="item"
        class="h-28 w-full rounded-xl"
      />
    </div>

    <UEmpty
      v-else-if="attempts.length === 0"
      icon="i-lucide-clipboard-list"
      title="Belum ada ujian"
      description="Masukkan kode ujian untuk mulai mengerjakan."
    />

    <div
      v-else
      class="grid gap-3"
    >
      <UCard
        v-for="attempt in attempts"
        :key="attempt.id"
      >
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate text-base font-semibold text-highlighted">
                {{ attempt.exam.title }}
              </h2>
              <UBadge
                :color="statusColor(attempt)"
                variant="subtle"
              >
                {{ statusLabel(attempt) }}
              </UBadge>
            </div>
            <p class="mt-2 text-sm text-muted">
              Kode {{ attempt.exam.code }} · Dimulai {{ formatDate(attempt.startedAt) }}
            </p>
            <p class="mt-1 text-sm text-muted">
              Nilai {{ scoreLabel(attempt) }}
            </p>
          </div>
          <UButton
            :to="examPath(attempt)"
            class="justify-center sm:shrink-0"
          >
            {{ isFinished(attempt) ? 'Lihat pembahasan' : 'Lanjutkan ujian' }}
          </UButton>
        </div>
      </UCard>
    </div>
  </div>
</template>
