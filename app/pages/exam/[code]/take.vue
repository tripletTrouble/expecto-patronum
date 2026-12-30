<script setup lang="ts">
import 'katex/dist/katex.min.css'

import { computed, reactive, ref, watch } from 'vue'
import { questionPlayerMap, type ClientExamQuestion, type QuestionAnswer } from '../../../components/exam/question-player'
import { useExamAutosave } from '../../../composables/useExamAutosave'
import { useExamTimer } from '../../../composables/useExamTimer'
import { getErrorStatus } from '../../../utils/get-error-status'

type ExamInfo = {
  title: string
}

type InProgressAttempt = {
  status: 'IN_PROGRESS'
  deadlineAt: string
  serverTime: string
  questions: {
    version: number
    questions: ClientExamQuestion[]
  }
  answers: Array<{ questionId: string, response: QuestionAnswer }>
}

type FinishedAttempt = {
  status: 'SUBMITTED' | 'EXPIRED'
  score: number | null
  maxScore: number | null
  percentage: number | null
}

type AttemptState = InProgressAttempt | FinishedAttempt

const route = useRoute()
const code = computed(() => String(route.params.code ?? ''))
const requestFetch = useRequestFetch()
const isQuestionPanelOpen = ref(false)
const currentIndex = ref(0)
const answers = reactive<Record<string, QuestionAnswer>>({})
const serverTime = ref<string | null>(null)
const timeExpired = ref(false)
const isSubmitModalOpen = ref(false)
const isSubmitting = ref(false)
const submitError = ref('')
let expirySubmitPromise: Promise<void> | null = null

const { data: exam, error: examError, status: examStatus, refresh: refreshExam } = await useAsyncData<ExamInfo>(
  `exam-take-info-${code.value}`,
  () => requestFetch<ExamInfo>(`/api/exam/${encodeURIComponent(code.value)}`),
)
const { data: attempt, error: attemptError, status: attemptStatus, refresh: refreshAttempt } = await useAsyncData<AttemptState>(
  `exam-take-attempt-${code.value}`,
  () => requestFetch<AttemptState>(`/api/exam/${encodeURIComponent(code.value)}/attempt`),
)

const inProgressAttempt = computed(() => attempt.value?.status === 'IN_PROGRESS' ? attempt.value : null)
const questions = computed(() => inProgressAttempt.value?.questions.questions ?? [])
const currentQuestion = computed(() => questions.value[currentIndex.value] ?? null)
const currentPlayer = computed(() => currentQuestion.value ? questionPlayerMap[currentQuestion.value.type as keyof typeof questionPlayerMap] : null)
const answeredCount = computed(() => questions.value.filter(question => hasAnswer(question.id)).length)
const unansweredCount = computed(() => Math.max(0, questions.value.length - answeredCount.value))
const isLoading = computed(() => examStatus.value === 'pending' || attemptStatus.value === 'pending')
const hasError = computed(() => Boolean(examError.value || attemptError.value))
const errorMessage = computed(() => {
  if (attemptError.value && getErrorStatus(attemptError.value) === 404) return 'Percobaan tidak ditemukan.'
  return 'Ujian gagal dimuat. Periksa koneksi lalu coba lagi.'
})
const timer = useExamTimer({
  onExpire: () => { void submitWhenExpired() },
})
const timerFormatted = computed(() => timer.formatted.value)
const timerWarning = computed(() => timer.warning.value)
const timerUrgent = computed(() => timer.remainingMs.value <= 10 * 60 * 1_000)
const autosave = useExamAutosave({
  code: code.value,
  onServerTime: (value) => {
    serverTime.value = value
    timer.syncServerTime(value)
  },
  onFinished: async () => { await navigateTo(`/exam/${encodeURIComponent(code.value)}/result`) },
})
const toast = useToast()

watch(autosave.status, (status) => {
  if (status === 'saved' && !isSubmitting.value && !timeExpired.value) {
    toast.add({ title: 'Jawaban tersimpan', color: 'primary', duration: 2_500 })
  }
  else if (status === 'offline') {
    toast.add({ title: 'Tidak ada koneksi', description: 'Jawaban akan disimpan saat koneksi kembali.', color: 'warning', duration: 4_000 })
  }
  else if (status === 'retrying') {
    toast.add({ title: 'Mencoba menyimpan jawaban lagi', color: 'warning', duration: 3_000 })
  }
  else if (status === 'failed') {
    toast.add({ title: 'Jawaban gagal disimpan', description: 'Pilih jawaban lagi untuk mencoba menyimpan.', color: 'error', duration: 0 })
  }
})

watch(attempt, (value) => {
  if (!value || value.status !== 'IN_PROGRESS') return
  serverTime.value = value.serverTime
  timer.sync({ deadlineAt: value.deadlineAt, serverTime: value.serverTime })
  for (const savedAnswer of value.answers) answers[savedAnswer.questionId] = savedAnswer.response
}, { immediate: true })

watch(questions, (value) => {
  if (currentIndex.value >= value.length) currentIndex.value = Math.max(0, value.length - 1)
}, { immediate: true })

if (getErrorStatus(examError.value) === 404) {
  await navigateTo('/')
}
else if (attemptError.value && getErrorStatus(attemptError.value) === 404) {
  await navigateTo(`/exam/${encodeURIComponent(code.value)}`)
}
else if (attempt.value?.status === 'SUBMITTED' || attempt.value?.status === 'EXPIRED') {
  await navigateTo(`/exam/${encodeURIComponent(code.value)}/result`)
}

useHead(() => ({ title: exam.value ? `${exam.value.title} - Mengerjakan ujian` : 'Mengerjakan ujian' }))

function hasAnswer(questionId: string) {
  const answer = answers[questionId]
  if (Array.isArray(answer)) return answer.length > 0
  if (answer && typeof answer === 'object') return Object.keys(answer).length > 0
  return answer !== undefined && answer !== null && answer !== ''
}

function selectQuestion(index: number) {
  if (index < 0 || index >= questions.value.length) return
  currentIndex.value = index
  isQuestionPanelOpen.value = false
}

function previousQuestion() {
  selectQuestion(currentIndex.value - 1)
}

function nextQuestion() {
  if (currentIndex.value === questions.value.length - 1) {
    openSubmitModal()
    return
  }

  selectQuestion(currentIndex.value + 1)
}

function updateAnswer(questionId: string, answer: QuestionAnswer) {
  answers[questionId] = answer
  autosave.enqueue(questionId, answer)
}

function openSubmitModal() {
  submitError.value = ''
  isSubmitModalOpen.value = true
}

async function submitExam() {
  if (isSubmitting.value || timeExpired.value) return

  isSubmitting.value = true
  submitError.value = ''
  try {
    const savesFlushed = await autosave.flush(5_000)
    if (!savesFlushed) {
      submitError.value = 'Jawaban belum tersimpan. Periksa koneksi lalu coba lagi.'
      return
    }

    await $fetch(`/api/exam/${encodeURIComponent(code.value)}/submit`, { method: 'POST', body: {} })
    await navigateTo(`/exam/${encodeURIComponent(code.value)}/result`)
  }
  catch {
    submitError.value = 'Ujian gagal dikirim. Periksa koneksi lalu coba lagi.'
  }
  finally {
    isSubmitting.value = false
  }
}

const submitRetryDelaysMs = [1_000, 2_000, 4_000] as const

async function submitWhenExpired() {
  if (expirySubmitPromise) return expirySubmitPromise
  timeExpired.value = true
  expirySubmitPromise = (async () => {
    await autosave.flush(1_500)
    let submitted = false
    for (let attempt = 0; attempt < submitRetryDelaysMs.length; attempt += 1) {
      if (attempt > 0) await new Promise(resolve => setTimeout(resolve, submitRetryDelaysMs[attempt - 1] ?? 4_000))
      try {
        await $fetch(`/api/exam/${encodeURIComponent(code.value)}/submit`, { method: 'POST', body: {} })
        submitted = true
        break
      }
      catch {
        // The next attempt read finalises an expired attempt on the server.
      }
    }
    if (!submitted) await refreshAttempt().catch(() => undefined)
    await navigateTo(`/exam/${encodeURIComponent(code.value)}/result`)
  })()
  return expirySubmitPromise
}

async function retry() {
  await Promise.all([refreshExam(), refreshAttempt()])
}
</script>

<template>
  <main
    class="app-shell exam-shell min-h-dvh bg-[var(--app-shell-bg)] px-4 py-4 text-[var(--app-shell-text)] sm:px-6 sm:py-6"
    :data-server-time="serverTime ?? undefined"
  >
    <div class="mx-auto w-full max-w-6xl">
      <div
        v-if="isLoading"
        class="rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-6"
        role="status"
        aria-live="polite"
      >
        Memuat ujian…
      </div>

      <UAlert
        v-else-if="hasError"
        color="error"
        variant="soft"
        :title="errorMessage"
        description="Coba muat ulang halaman ini untuk melanjutkan."
        role="alert"
      >
        <template #actions>
          <UButton
            color="error"
            variant="outline"
            @click="retry"
          >
            Coba lagi
          </UButton>
        </template>
      </UAlert>

      <template v-else-if="inProgressAttempt && currentQuestion">
        <header class="mb-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-[var(--app-shell-border)] pb-4">
          <div class="min-w-0">
            <p class="truncate text-lg font-semibold sm:text-xl">
              {{ exam?.title }}
            </p>
            <p class="text-sm text-[var(--app-shell-muted)]">
              Soal {{ currentIndex + 1 }} dari {{ questions.length }}
            </p>
          </div>
          <span
            class="rounded-full border px-4 py-2 text-center text-2xl font-bold tabular-nums sm:px-5 sm:text-3xl"
            :class="timerUrgent ? 'border-error bg-error/10 text-error' : 'border-primary bg-primary/10 text-primary'"
            aria-label="Sisa waktu"
          >{{ timerFormatted }}</span>
          <div class="flex justify-self-end">
            <UButton
              size="sm"
              :disabled="timeExpired || isSubmitting"
              @click="openSubmitModal"
            >
              Kirim jawaban
            </UButton>
          </div>
        </header>

        <UAlert
          v-if="timeExpired"
          class="mb-4"
          color="warning"
          variant="soft"
          title="Waktu habis"
          description="Jawaban sedang dikirim dan ujian akan diselesaikan."
          role="alert"
          aria-live="assertive"
        />
        <UAlert
          v-else-if="timerWarning === 'one-minute'"
          class="mb-4"
          color="warning"
          variant="soft"
          title="Sisa waktu 1 menit"
          description="Segera periksa jawaban kamu."
          role="alert"
          aria-live="assertive"
        />
        <UAlert
          v-else-if="timerWarning === 'five-minutes'"
          class="mb-4"
          color="error"
          variant="soft"
          title="Sisa waktu 5 menit"
          description="Segera periksa jawaban kamu."
          role="alert"
          aria-live="assertive"
        />

        <div class="grid gap-4 md:grid-cols-[minmax(0,1fr)_15rem]">
          <section
            class="rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 sm:p-6"
            aria-label="Pertanyaan ujian"
          >
            <component
              :is="currentPlayer"
              v-if="currentPlayer"
              :question="currentQuestion"
              :answer="answers[currentQuestion.id]"
              @update:answer="updateAnswer(currentQuestion.id, $event)"
            />
            <UAlert
              v-else
              color="error"
              variant="soft"
              title="Jenis soal tidak dikenali"
              description="Soal ini tidak dapat ditampilkan. Hubungi pengawas ujian."
              role="alert"
            />

            <nav
              class="mt-6 grid grid-cols-3 gap-2 border-t border-[var(--app-shell-border)] pt-4 md:grid-cols-2"
              aria-label="Navigasi soal"
            >
              <UButton
                class="exam-navigation-previous w-full min-w-0 justify-center border-[var(--app-shell-border)]"
                variant="outline"
                color="neutral"
                :disabled="currentIndex === 0"
                @click="previousQuestion"
              >
                <span class="block truncate">Sebelumnya</span>
              </UButton>
              <UButton
                class="w-full min-w-0 justify-center md:hidden"
                variant="soft"
                @click="isQuestionPanelOpen = true"
              >
                <span class="block truncate">Daftar soal</span>
              </UButton>
              <UButton
                class="w-full min-w-0 justify-center"
                @click="nextQuestion"
              >
                <span class="block truncate">{{ currentIndex === questions.length - 1 ? 'Kirim jawaban' : 'Berikutnya' }}</span>
              </UButton>
            </nav>
          </section>

          <aside
            class="hidden rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 md:block"
            aria-label="Daftar soal"
          >
            <h2 class="text-sm font-semibold text-[var(--app-shell-text)]">
              Daftar soal
            </h2>
            <div class="mt-3 grid grid-cols-4 gap-2">
              <button
                v-for="(question, index) in questions"
                :key="question.id"
                type="button"
                class="relative min-h-10 rounded-lg border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :class="index === currentIndex ? 'border-primary bg-primary text-white' : hasAnswer(question.id) ? 'border-primary/50 bg-primary/10 text-[var(--app-shell-text)]' : 'border-[var(--app-shell-border)] text-[var(--app-shell-muted)]'"
                :aria-label="`Buka soal ${index + 1}${hasAnswer(question.id) ? ', sudah dijawab' : ', belum dijawab'}`"
                :aria-current="index === currentIndex ? 'step' : undefined"
                @click="selectQuestion(index)"
              >
                {{ index + 1 }}
                <span
                  v-if="hasAnswer(question.id)"
                  class="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-primary text-white"
                  aria-hidden="true"
                >
                  <svg
                    class="size-3.5"
                    viewBox="0 0 20 20"
                    fill="none"
                  >
                    <path
                      d="m4 10 4 4 8-8"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2.5"
                    />
                  </svg>
                </span>
              </button>
            </div>
          </aside>
        </div>

        <div
          v-if="isQuestionPanelOpen"
          class="fixed inset-0 z-20 bg-slate-950/70 md:hidden"
          @click.self="isQuestionPanelOpen = false"
        >
          <aside
            class="ml-auto h-full w-[min(19rem,88vw)] overflow-y-auto border-l border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-5"
            role="dialog"
            aria-modal="true"
            aria-label="Daftar soal"
          >
            <div class="flex items-center justify-between gap-3">
              <h2 class="font-semibold">
                Daftar soal
              </h2>
              <UButton
                icon="i-lucide-x"
                color="neutral"
                variant="ghost"
                aria-label="Tutup daftar soal"
                @click="isQuestionPanelOpen = false"
              />
            </div>
            <div class="mt-4 grid grid-cols-4 gap-2">
              <button
                v-for="(question, index) in questions"
                :key="question.id"
                type="button"
                class="relative min-h-11 rounded-lg border text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :class="index === currentIndex ? 'border-primary bg-primary text-white' : hasAnswer(question.id) ? 'border-primary/50 bg-primary/10 text-[var(--app-shell-text)]' : 'border-[var(--app-shell-border)] text-[var(--app-shell-muted)]'"
                :aria-label="`Buka soal ${index + 1}${hasAnswer(question.id) ? ', sudah dijawab' : ', belum dijawab'}`"
                @click="selectQuestion(index)"
              >
                {{ index + 1 }}
                <span
                  v-if="hasAnswer(question.id)"
                  class="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-primary text-white"
                  aria-hidden="true"
                >
                  <svg
                    class="size-3.5"
                    viewBox="0 0 20 20"
                    fill="none"
                  >
                    <path
                      d="m4 10 4 4 8-8"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2.5"
                    />
                  </svg>
                </span>
              </button>
            </div>
          </aside>
        </div>
      </template>

      <UModal
        v-model:open="isSubmitModalOpen"
        title="Kirim jawaban"
        :close="!isSubmitting"
      >
        <template #body>
          <div class="space-y-4 text-sm leading-6 text-[var(--app-shell-muted)]">
            <p>
              Periksa kembali jawaban kamu sebelum mengirim. Setelah dikirim, jawaban tidak dapat diubah.
            </p>
            <dl class="grid grid-cols-2 gap-3">
              <div class="rounded-xl bg-primary/10 p-3">
                <dt class="text-[var(--app-shell-muted)]">
                  Sudah dijawab
                </dt>
                <dd class="mt-1 text-lg font-semibold text-primary">
                  {{ answeredCount }} soal
                </dd>
              </div>
              <div class="rounded-xl bg-[var(--app-shell-bg)] p-3">
                <dt class="text-[var(--app-shell-muted)]">
                  Belum dijawab
                </dt>
                <dd class="mt-1 text-lg font-semibold text-[var(--app-shell-text)]">
                  {{ unansweredCount }} soal
                </dd>
              </div>
            </dl>
            <UAlert
              v-if="submitError"
              color="error"
              variant="soft"
              :description="submitError"
              role="alert"
            />
          </div>
        </template>
        <template #footer>
          <UButton
            color="neutral"
            variant="outline"
            :disabled="isSubmitting"
            @click="isSubmitModalOpen = false"
          >
            Periksa lagi
          </UButton>
          <UButton
            :loading="isSubmitting"
            :disabled="isSubmitting"
            @click="submitExam"
          >
            Kirim sekarang
          </UButton>
        </template>
      </UModal>
    </div>
  </main>
</template>
