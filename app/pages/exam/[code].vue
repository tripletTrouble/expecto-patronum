<script setup lang="ts">
import { guestAttemptBodySchema, type GuestAttemptBody } from '#shared/exam-attempt'
import { formatExamResult } from '../../utils/exam-result'
import { getErrorStatus } from '../../utils/get-error-status'
import { safeRedirect } from '../../utils/safe-redirect'

type PublicExamInfo = {
  title: string
  description: string | null
  duration: number
  questionCount: number
  access: 'ACCOUNT_ONLY' | 'GUEST_ONLY' | 'BOTH'
}

type CurrentUser = {
  role: 'ADMIN' | 'TEACHER' | 'STUDENT'
  status: 'APPROVED' | 'PENDING' | 'REJECTED'
}

type AttemptState
  = | { status: 'IN_PROGRESS', deadlineAt: string, serverTime: string }
    | { status: 'SUBMITTED' | 'EXPIRED', score: number | null, maxScore: number | null, percentage: number | null }

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const isExamLandingPage = computed(() => route.path === `/exam/${encodeURIComponent(code.value)}`)
const requestFetch = useRequestFetch()
const guestForm = reactive<GuestAttemptBody>({ name: '', className: '', number: '' })
const formError = ref('')
const isStarting = ref(false)

const { data: exam, error: examError } = await useFetch<PublicExamInfo>(() => `/api/exam/${encodeURIComponent(code.value)}`)
const { data: currentUser } = await useAsyncData<CurrentUser | null>(
  `exam-user-${code.value}`,
  () => requestFetch<CurrentUser>('/api/auth/me').catch(() => null),
)
const { data: attempt, refresh: refreshAttempt } = await useAsyncData<AttemptState | null>(
  `exam-attempt-${code.value}`,
  () => requestFetch<AttemptState>(`/api/exam/${encodeURIComponent(code.value)}/attempt`).catch(() => null),
)

const accessLabels = {
  ACCOUNT_ONLY: 'Khusus akun',
  GUEST_ONLY: 'Khusus tamu',
  BOTH: 'Akun atau tamu',
} as const

const returnPath = computed(() => safeRedirect(route.fullPath))
const loginPath = computed(() => `/login?redirect=${encodeURIComponent(returnPath.value)}`)
const registerPath = computed(() => `/register?redirect=${encodeURIComponent(returnPath.value)}`)
const isStudent = computed(() => currentUser.value?.role === 'STUDENT' && currentUser.value.status === 'APPROVED')
const isStaff = computed(() => currentUser.value?.role === 'TEACHER' || currentUser.value?.role === 'ADMIN')
const usesGuestForm = computed(() => exam.value?.access === 'GUEST_ONLY' || (exam.value?.access === 'BOTH' && !isStudent.value))
const guestNameError = computed(() => {
  if (!guestForm.name || !guestForm.name.trim()) return 'Nama wajib diisi.'
  if (guestForm.name.trim().length > 100) return 'Nama terlalu panjang.'
  return ''
})
const guestClassError = computed(() => (guestForm.className ?? '').trim().length > 50 ? 'Kelas terlalu panjang.' : '')
const guestNumberError = computed(() => (guestForm.number ?? '').trim().length > 50 ? 'Nomor terlalu panjang.' : '')
const finishedAttempt = computed(() => attempt.value?.status === 'SUBMITTED' || attempt.value?.status === 'EXPIRED' ? attempt.value : null)
const finishedResult = computed(() => formatExamResult({
  score: finishedAttempt.value?.score ?? null,
  maxScore: finishedAttempt.value?.maxScore ?? null,
  percentage: finishedAttempt.value?.percentage ?? null,
}))

if (getErrorStatus(examError.value) === 404) {
  await navigateTo('/')
}

useHead(() => ({ title: exam.value ? `${exam.value.title} - Ujian` : 'Ujian tidak ditemukan' }))

function apiErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'data' in error) {
    const response = error.data as { message?: string } | undefined
    if (response?.message) return response.message
  }
  return 'Ujian gagal dimulai. Silakan coba lagi.'
}

async function startExam() {
  formError.value = ''
  const body = usesGuestForm.value
    ? { name: guestForm.name, className: guestForm.className, number: guestForm.number }
    : undefined

  if (usesGuestForm.value) {
    const parsed = guestAttemptBodySchema.safeParse(body)
    if (!parsed.success) {
      formError.value = parsed.error.issues[0]?.message ?? 'Data peserta tidak valid.'
      return
    }
  }

  isStarting.value = true
  try {
    await $fetch(`/api/exam/${encodeURIComponent(code.value)}`, { method: 'POST', body })
    await navigateTo(`/exam/${encodeURIComponent(code.value)}/take`)
  }
  catch (error: unknown) {
    formError.value = apiErrorMessage(error)
    await refreshAttempt()
  }
  finally {
    isStarting.value = false
  }
}

async function continueExam() {
  await navigateTo(`/exam/${encodeURIComponent(code.value)}/take`)
}
</script>

<template>
  <!-- eslint-disable vue/no-multiple-template-root -->
  <main
    v-if="isExamLandingPage"
    class="app-shell exam-shell min-h-dvh bg-[var(--app-shell-bg)] px-5 py-8 text-[var(--app-shell-text)] sm:px-8 sm:py-12"
  >
    <div class="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-2xl items-center">
      <UCard
        v-if="exam"
        class="w-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] ring-1 ring-[var(--app-shell-border)]"
        :ui="{ body: 'p-6 sm:p-10' }"
      >
        <p class="text-sm font-semibold uppercase tracking-[.14em] text-primary">
          Informasi ujian
        </p>
        <h1 class="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
          {{ exam.title }}
        </h1>
        <p
          v-if="exam.description"
          class="mt-4 whitespace-pre-wrap leading-7 text-[var(--app-shell-muted)]"
        >
          {{ exam.description }}
        </p>

        <dl class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-xl bg-[var(--app-shell-bg)] p-4">
            <dt class="text-sm text-[var(--app-shell-muted)]">
              Durasi
            </dt><dd class="mt-1 font-semibold">
              {{ exam.duration }} menit
            </dd>
          </div>
          <div class="rounded-xl bg-[var(--app-shell-bg)] p-4">
            <dt class="text-sm text-[var(--app-shell-muted)]">
              Jumlah soal
            </dt><dd class="mt-1 font-semibold">
              {{ exam.questionCount }} soal
            </dd>
          </div>
          <div class="rounded-xl bg-[var(--app-shell-bg)] p-4">
            <dt class="text-sm text-[var(--app-shell-muted)]">
              Akses
            </dt><dd class="mt-1 font-semibold">
              {{ accessLabels[exam.access] }}
            </dd>
          </div>
        </dl>

        <div class="mt-8 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 text-sm leading-6 text-[var(--app-shell-text)]">
          Timer dimulai segera setelah ujian dimulai dan tidak dapat dijeda.
        </div>

        <div
          v-if="finishedAttempt"
          class="mt-8 space-y-3"
          role="status"
        >
          <h2 class="text-xl font-semibold">
            Ujian sudah selesai
          </h2>
          <p class="text-[var(--app-shell-muted)]">
            Nilai kamu: <strong>{{ finishedResult.score }}</strong>
            <span> (Jawaban benar: {{ finishedResult.correctAnswers }})</span>
          </p>
        </div>

        <div
          v-else-if="attempt?.status === 'IN_PROGRESS'"
          class="mt-8 space-y-4"
        >
          <p class="text-[var(--app-shell-muted)]">
            Kamu memiliki ujian yang sedang berlangsung.
          </p>
          <UButton
            block
            size="lg"
            @click="continueExam"
          >
            Lanjutkan ujian
          </UButton>
        </div>

        <template v-else-if="isStaff && exam.access === 'ACCOUNT_ONLY'">
          <UAlert
            class="mt-8"
            color="warning"
            variant="soft"
            title="Ujian untuk akun siswa"
            description="Masuk sebagai siswa yang disetujui untuk mengikuti ujian ini."
          />
        </template>

        <template v-else-if="exam.access === 'ACCOUNT_ONLY' && !isStudent">
          <div class="mt-8 space-y-4">
            <p class="text-[var(--app-shell-muted)]">
              Ujian ini hanya dapat diikuti oleh akun siswa.
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <UButton
                block
                size="lg"
                :to="loginPath"
              >
                Masuk
              </UButton>
              <UButton
                block
                size="lg"
                variant="outline"
                color="neutral"
                :to="registerPath"
              >
                Daftar
              </UButton>
            </div>
          </div>
        </template>

        <template v-else-if="usesGuestForm">
          <form
            class="mt-8 space-y-5"
            @submit.prevent="startExam"
          >
            <div>
              <label
                for="guest-name"
                class="mb-2 block text-sm font-medium"
              >Nama peserta <span aria-hidden="true">*</span></label>
              <UInput
                id="guest-name"
                v-model="guestForm.name"
                name="name"
                autocomplete="name"
                required
                maxlength="100"
                class="w-full"
                size="lg"
              />
              <p
                class="mt-1 min-h-5 text-sm text-red-200"
                aria-live="polite"
              >
                {{ guestNameError }}
              </p>
            </div>
            <div>
              <label
                for="guest-class"
                class="mb-2 block text-sm font-medium"
              >Kelas <span class="text-[var(--app-shell-muted)]">(opsional)</span></label>
              <UInput
                id="guest-class"
                v-model="guestForm.className"
                name="className"
                maxlength="50"
                class="w-full"
                size="lg"
              />
              <p
                class="mt-1 min-h-5 text-sm text-red-200"
                aria-live="polite"
              >
                {{ guestClassError }}
              </p>
            </div>
            <div>
              <label
                for="guest-number"
                class="mb-2 block text-sm font-medium"
              >Nomor peserta <span class="text-[var(--app-shell-muted)]">(opsional)</span></label>
              <UInput
                id="guest-number"
                v-model="guestForm.number"
                name="number"
                maxlength="50"
                class="w-full"
                size="lg"
              />
              <p
                class="mt-1 min-h-5 text-sm text-red-200"
                aria-live="polite"
              >
                {{ guestNumberError }}
              </p>
            </div>
            <UAlert
              v-if="formError"
              color="error"
              variant="soft"
              :description="formError"
              role="alert"
            />
            <UButton
              type="submit"
              block
              size="lg"
              :loading="isStarting"
            >
              Mulai ujian
            </UButton>
            <UButton
              v-if="exam.access === 'BOTH'"
              block
              variant="link"
              :to="loginPath"
            >
              Masuk sebagai siswa
            </UButton>
          </form>
        </template>

        <template v-else-if="isStudent">
          <div class="mt-8 space-y-4">
            <UAlert
              v-if="formError"
              color="error"
              variant="soft"
              :description="formError"
              role="alert"
            />
            <UButton
              block
              size="lg"
              :loading="isStarting"
              @click="startExam"
            >
              Mulai ujian
            </UButton>
          </div>
        </template>
      </UCard>

      <UCard
        v-else
        class="w-full border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] text-center ring-1 ring-[var(--app-shell-border)]"
        :ui="{ body: 'p-8 sm:p-12' }"
      >
        <UIcon
          name="i-lucide-search-x"
          class="mx-auto size-12 text-primary"
          aria-hidden="true"
        />
        <h1 class="mt-5 text-2xl font-semibold">
          Ujian tidak ditemukan
        </h1>
        <p class="mt-3 text-[var(--app-shell-muted)]">
          Kode ujian tidak valid atau ujian tersebut sudah tidak dipublikasikan.
        </p>
        <UButton
          to="/"
          class="mt-7"
          variant="outline"
          color="neutral"
        >
          Kembali ke beranda
        </UButton>
      </UCard>
    </div>
  </main>
  <NuxtPage />
</template>
