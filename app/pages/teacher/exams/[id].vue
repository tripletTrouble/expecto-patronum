<script setup lang="ts">
import ExamSettingsForm from '../../../components/teacher/exams/ExamSettingsForm.vue'
import QuestionPreview from '../../../components/teacher/questions/QuestionPreview.vue'
import type { ExamSettings } from '#shared/exam-settings'
import { examErrorDetails } from '../../../utils/exam-error'
import { buildExamShareLink } from '../../../utils/exam-share'
import { flattenCategoryOptions } from '../../../utils/category-tree'

definePageMeta({ layout: 'dashboard' })

type QuestionType = 'SINGLE' | 'MULTIPLE' | 'MATCHING' | 'TRUE_FALSE'
type Question = {
  id: string
  type: QuestionType
  body: string
  bodyText: string
  points: number
  options: Array<{ id: string, text: string, isCorrect: boolean, side: string | null, matchKey: string | null }>
}
type QuestionResponse = {
  data: Question[]
  pagination: { page: number, pageSize: number, total: number, totalPages: number }
}
type CategoryResponse = { data: Array<{ id: string, name: string, parentId: string | null }> }
type ExamQuestion = Question & { order: number }
type ExamDetail = ExamSettings & {
  id: string
  status: 'DRAFT' | 'PUBLISHED'
  code: string
  questions: ExamQuestion[]
  questionCount: number
  totalScore: number
}
const route = useRoute()
const examId = String(route.params.id)
const isResultsRoute = computed(() => route.path.includes('/results'))
const exam = ref<ExamDetail | null>(null)
const isLoading = ref(true)
const isSubmitting = ref(false)
const errorMessage = ref('')
const fieldErrors = ref<Record<string, string>>({})
const bankQuestions = ref<Question[]>([])
const categories = ref<Array<{ id: string, name: string, parentId: string | null }>>([])
const bankPagination = ref<QuestionResponse['pagination']>({ page: 1, pageSize: 12, total: 0, totalPages: 0 })
const search = ref('')
const categoryId = ref<string | undefined>(undefined)
const isBankLoading = ref(false)
const isSavingQuestions = ref(false)
const questionError = ref('')
const questionsSaved = ref(true)
const previewQuestion = ref<Question | null>(null)
const isPreviewOpen = ref(false)
const isPublicationModalOpen = ref(false)
const publicationAction = ref<'publish' | 'unpublish'>('publish')
const publicationProblems = ref<string[]>([])
const isPublishing = ref(false)
const copyFeedback = ref<'code' | 'link' | 'error' | ''>('')
const runtimeConfig = useRuntimeConfig()
const categoryOptions = computed(() => [
  { label: 'Semua kategori', value: undefined },
  ...flattenCategoryOptions(categories.value).map(category => ({ label: category.label, value: category.id })),
])

const examShareLink = computed(() => exam.value?.status === 'PUBLISHED'
  ? buildExamShareLink(runtimeConfig.public.appBaseUrl, exam.value.code)
  : '')

function accessDescription(access: ExamSettings['access']) {
  if (access === 'ACCOUNT_ONLY') return 'Hanya siswa yang masuk ke akun dapat membuka ujian ini.'
  if (access === 'GUEST_ONLY') return 'Peserta dapat membuka ujian ini tanpa akun menggunakan nama mereka.'
  return 'Siswa yang masuk dan peserta tanpa akun dapat membuka ujian ini.'
}

async function copyShareValue(value: string, target: 'code' | 'link') {
  copyFeedback.value = ''
  if (!value || !navigator.clipboard) {
    copyFeedback.value = 'error'
    return
  }
  try {
    await navigator.clipboard.writeText(value)
    copyFeedback.value = target
  }
  catch {
    copyFeedback.value = 'error'
  }
}

useHead(() => ({ title: `${exam.value?.title ?? 'Ujian'} - Expecto Patronum` }))

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error) return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function typeLabel(type: QuestionType) {
  if (type === 'MULTIPLE') return 'Pilihan ganda complex'
  if (type === 'MATCHING') return 'Mencocokkan'
  if (type === 'TRUE_FALSE') return 'Benar atau Salah'
  return 'Pilihan ganda'
}

function selectedIds() {
  return new Set(exam.value?.questions.map(question => question.id) ?? [])
}

function markQuestionsChanged() {
  questionsSaved.value = false
  questionError.value = ''
}

function addQuestion(question: Question) {
  if (!exam.value || exam.value.status !== 'DRAFT' || selectedIds().has(question.id)) return
  exam.value.questions.push({ ...question, order: exam.value.questions.length + 1 })
  exam.value.questionCount = exam.value.questions.length
  markQuestionsChanged()
}

function removeQuestion(index: number) {
  if (!exam.value || exam.value.status !== 'DRAFT') return
  exam.value.questions.splice(index, 1)
  exam.value.questions.forEach((question, questionIndex) => question.order = questionIndex + 1)
  exam.value.questionCount = exam.value.questions.length
  markQuestionsChanged()
}

function moveQuestion(index: number, direction: -1 | 1) {
  if (!exam.value || exam.value.status !== 'DRAFT') return
  const nextIndex = index + direction
  if (nextIndex < 0 || nextIndex >= exam.value.questions.length) return
  const questions = exam.value.questions
  const current = questions[index]
  const next = questions[nextIndex]
  if (!current || !next) return
  questions[index] = next
  questions[nextIndex] = current
  questions.forEach((question, questionIndex) => question.order = questionIndex + 1)
  markQuestionsChanged()
}

async function loadQuestionBank() {
  isBankLoading.value = true
  questionError.value = ''
  try {
    const [response, categoryResponse] = await Promise.all([
      useRequestFetch()<QuestionResponse>('/api/teacher/questions', {
        query: { search: search.value.trim() || undefined, categoryId: categoryId.value, page: bankPagination.value.page, pageSize: bankPagination.value.pageSize },
      }),
      useRequestFetch()<CategoryResponse>('/api/teacher/categories'),
    ])
    bankQuestions.value = response.data
    bankPagination.value = response.pagination
    categories.value = categoryResponse.data
  }
  catch (error: unknown) {
    questionError.value = messageFrom(error, 'Bank soal belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isBankLoading.value = false
  }
}

async function saveQuestions() {
  if (!exam.value || exam.value.status !== 'DRAFT') return
  isSavingQuestions.value = true
  questionError.value = ''
  try {
    const result = await $fetch<{ questions: Array<{ id: string, type: QuestionType, preview: string }>, totalScore: number }>(`/api/teacher/exams/${examId}/questions`, {
      method: 'PUT',
      body: exam.value.questions.map(question => question.id),
    })
    exam.value.totalScore = result.totalScore
    exam.value.questionCount = result.questions.length
    questionsSaved.value = true
  }
  catch (error: unknown) {
    questionError.value = messageFrom(error, 'Susunan soal belum dapat disimpan. Perubahan Anda tetap tersimpan di halaman ini.')
  }
  finally {
    isSavingQuestions.value = false
  }
}

function showPreview(question: Question) {
  previewQuestion.value = question
  isPreviewOpen.value = true
}

async function loadExam() {
  try {
    exam.value = await useRequestFetch()<ExamDetail>(`/api/teacher/exams/${examId}`)
  }
  catch (error: unknown) {
    errorMessage.value = messageFrom(error, 'Ujian belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

async function updateExam(values: ExamSettings) {
  isSubmitting.value = true
  errorMessage.value = ''
  fieldErrors.value = {}
  try {
    await $fetch(`/api/teacher/exams/${examId}`, { method: 'PATCH', body: values })
    await loadExam()
  }
  catch (error: unknown) {
    const details = examErrorDetails(error)
    errorMessage.value = details.message === 'Ujian belum dapat disimpan. Silakan periksa kembali isian Anda.'
      ? messageFrom(error, details.message)
      : details.message
    fieldErrors.value = details.fields
  }
  finally {
    isSubmitting.value = false
  }
}

function openPublicationConfirmation(action: 'publish' | 'unpublish') {
  publicationAction.value = action
  publicationProblems.value = []
  isPublicationModalOpen.value = true
}

async function confirmPublication() {
  isPublishing.value = true
  publicationProblems.value = []
  try {
    await $fetch(`/api/teacher/exams/${examId}/${publicationAction.value}`, { method: 'POST' })
    isPublicationModalOpen.value = false
    await loadExam()
  }
  catch (error: unknown) {
    const data = error && typeof error === 'object' && 'data' in error ? error.data as { problems?: Array<{ message: string }>, message?: string } : undefined
    publicationProblems.value = data?.problems?.map(problem => problem.message) ?? [data?.message ?? 'Perubahan status ujian belum dapat disimpan.']
  }
  finally {
    isPublishing.value = false
  }
}

if (!isResultsRoute.value) {
  await loadExam()
  if (exam.value) await loadQuestionBank()
}
</script>

<template>
  <NuxtPage v-if="isResultsRoute" />
  <section
    v-else
    class="mx-auto w-full max-w-3xl space-y-5"
  >
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm text-primary">
          Pengaturan ujian
        </p>
        <h1 class="text-2xl font-semibold text-highlighted">
          {{ exam?.status === 'PUBLISHED' ? 'Lihat ujian' : 'Ubah ujian' }}
        </h1>
      </div>
      <UBadge
        v-if="exam"
        :color="exam.status === 'DRAFT' ? 'warning' : 'success'"
        variant="subtle"
      >
        {{ exam.status === 'DRAFT' ? 'Draf' : 'Terpublikasi' }}
      </UBadge>
      <UButton
        v-if="exam"
        :color="exam.status === 'DRAFT' ? 'primary' : 'warning'"
        :disabled="isPublishing"
        @click="openPublicationConfirmation(exam.status === 'DRAFT' ? 'publish' : 'unpublish')"
      >
        {{ exam.status === 'DRAFT' ? 'Publikasikan' : 'Batalkan publikasi' }}
      </UButton>
    </div>

    <UAlert
      v-if="isLoading"
      description="Memuat pengaturan ujian..."
      role="status"
    />
    <UAlert
      v-else-if="errorMessage && !exam"
      color="error"
      :description="errorMessage"
      role="alert"
    />
    <AppCard v-else-if="exam">
      <UAlert
        v-if="exam.status === 'PUBLISHED'"
        color="warning"
        variant="subtle"
        class="mb-5"
        description="Pengaturan ini hanya dapat dilihat. Ujian harus dibatalkan publikasinya terlebih dahulu sebelum dapat diubah."
      />
      <ExamSettingsForm
        :initial-values="exam"
        :read-only="exam.status === 'PUBLISHED'"
        :submitting="isSubmitting"
        :server-error="errorMessage"
        :server-field-errors="fieldErrors"
        @submit="updateExam"
        @cancel="navigateTo('/teacher/exams')"
      />
    </AppCard>

    <AppCard v-if="exam">
      <template v-if="exam.status === 'PUBLISHED'">
        <div class="space-y-5">
          <div>
            <p class="text-sm text-primary">
              Bagikan ujian
            </p>
            <h2 class="text-xl font-semibold text-highlighted">
              Peserta siap masuk
            </h2>
            <p class="mt-1 text-sm text-muted">
              {{ accessDescription(exam.access) }}
            </p>
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="rounded-xl border border-default bg-elevated/40 p-4">
              <p class="text-sm text-muted">
                Kode ujian
              </p>
              <p class="mt-2 break-all text-3xl font-bold tracking-[0.18em] text-highlighted">
                {{ exam.code.toUpperCase() }}
              </p>
              <UButton
                class="mt-4 w-full justify-center"
                icon="i-lucide-copy"
                variant="soft"
                @click="copyShareValue(exam.code, 'code')"
              >
                Salin kode
              </UButton>
            </div>
            <div class="rounded-xl border border-default bg-elevated/40 p-4">
              <p class="text-sm text-muted">
                Tautan ujian
              </p>
              <p
                v-if="examShareLink"
                class="mt-2 min-h-12 break-all text-sm font-medium text-highlighted"
              >
                {{ examShareLink }}
              </p>
              <p
                v-else
                class="mt-2 min-h-12 text-sm text-error"
              >
                Tautan belum tersedia. Hubungi pengelola aplikasi.
              </p>
              <UButton
                class="mt-4 w-full justify-center"
                icon="i-lucide-copy"
                variant="soft"
                :disabled="!examShareLink"
                @click="copyShareValue(examShareLink, 'link')"
              >
                Salin tautan
              </UButton>
            </div>
          </div>
          <p
            v-if="copyFeedback === 'code'"
            class="text-sm text-success"
            role="status"
          >
            Kode ujian berhasil disalin.
          </p>
          <p
            v-else-if="copyFeedback === 'link'"
            class="text-sm text-success"
            role="status"
          >
            Tautan ujian berhasil disalin.
          </p>
          <p
            v-else-if="copyFeedback === 'error'"
            class="text-sm text-error"
            role="alert"
          >
            Tidak dapat menyalin. Silakan salin teksnya secara manual.
          </p>
        </div>
      </template>
      <UAlert
        v-else
        color="warning"
        variant="subtle"
        title="Ujian belum dipublikasikan"
        description="Publikasikan ujian terlebih dahulu untuk melihat kode dan tautan yang dapat dibagikan."
      />
    </AppCard>

    <AppCard v-if="exam">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p class="text-sm text-primary">
            Penyusun soal
          </p>
          <h2 class="text-xl font-semibold text-highlighted">
            Pilih soal untuk ujian
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ exam.questionCount }} soal · {{ exam.totalScore }} poin
            <span
              v-if="!questionsSaved"
              class="font-medium text-warning"
            > · Ada perubahan yang belum disimpan</span>
          </p>
        </div>
        <UButton
          v-if="exam.status === 'DRAFT'"
          icon="i-lucide-save"
          :loading="isSavingQuestions"
          :disabled="questionsSaved"
          @click="saveQuestions"
        >
          Simpan susunan
        </UButton>
      </div>

      <UAlert
        v-if="exam.status === 'PUBLISHED'"
        color="warning"
        variant="subtle"
        class="mt-4"
        description="Daftar soal hanya dapat dilihat. Ujian harus dibatalkan publikasinya terlebih dahulu sebelum dapat diubah."
      />
      <UAlert
        v-if="questionError"
        color="error"
        variant="soft"
        class="mt-4"
        :description="questionError"
        role="alert"
      />

      <div class="mt-5 grid gap-6 lg:grid-cols-2">
        <div class="space-y-3">
          <h3 class="font-medium text-highlighted">
            Soal dalam ujian
          </h3>
          <p
            v-if="exam.questions.length === 0"
            class="rounded-xl border border-dashed border-default p-5 text-sm text-muted"
          >
            Belum ada soal yang dipilih.
          </p>
          <div
            v-for="(question, index) in exam.questions"
            :key="question.id"
            class="rounded-xl border border-default p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="mb-2 flex flex-wrap gap-2 text-xs text-muted">
                  <span class="rounded-full bg-primary/10 px-2 py-1">{{ index + 1 }}</span>
                  <span class="rounded-full bg-primary/10 px-2 py-1">{{ typeLabel(question.type) }}</span>
                  <span class="rounded-full bg-primary/10 px-2 py-1">{{ question.points }} poin</span>
                </div>
                <p class="line-clamp-2 text-sm text-highlighted">
                  {{ question.bodyText }}
                </p>
              </div>
              <UButton
                icon="i-lucide-eye"
                color="neutral"
                variant="ghost"
                aria-label="Pratinjau soal"
                @click="showPreview(question)"
              />
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              <UButton
                size="sm"
                color="neutral"
                variant="soft"
                :disabled="exam.status === 'PUBLISHED' || index === 0"
                aria-label="Pindah ke atas"
                @click="moveQuestion(index, -1)"
              >
                Naik
              </UButton>
              <UButton
                size="sm"
                color="neutral"
                variant="soft"
                :disabled="exam.status === 'PUBLISHED' || index === exam.questions.length - 1"
                aria-label="Pindah ke bawah"
                @click="moveQuestion(index, 1)"
              >
                Turun
              </UButton>
              <UButton
                size="sm"
                color="error"
                variant="ghost"
                :disabled="exam.status === 'PUBLISHED'"
                @click="removeQuestion(index)"
              >
                Hapus
              </UButton>
            </div>
          </div>
        </div>

        <div class="space-y-3">
          <h3 class="font-medium text-highlighted">
            Bank soal
          </h3>
          <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
            <UInput
              v-model="search"
              icon="i-lucide-search"
              placeholder="Cari isi soal"
              aria-label="Cari isi soal"
              @change="bankPagination.page = 1; loadQuestionBank()"
            />
            <USelect
              v-model="categoryId"
              :items="categoryOptions"
              placeholder="Semua kategori"
              aria-label="Filter kategori"
              @update:model-value="bankPagination.page = 1; loadQuestionBank()"
            />
          </div>
          <UAlert
            v-if="isBankLoading"
            description="Memuat bank soal..."
            role="status"
          />
          <p
            v-else-if="bankQuestions.length === 0"
            class="rounded-xl border border-dashed border-default p-5 text-sm text-muted"
          >
            Tidak ada soal yang sesuai.
          </p>
          <div
            v-for="question in bankQuestions"
            v-else
            :key="question.id"
            class="rounded-xl border border-default p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <span class="mb-2 inline-block rounded-full bg-primary/10 px-2 py-1 text-xs text-muted">{{ typeLabel(question.type) }} · {{ question.points }} poin</span>
                <p class="line-clamp-3 text-sm text-highlighted">
                  {{ question.bodyText }}
                </p>
              </div>
              <UButton
                icon="i-lucide-eye"
                color="neutral"
                variant="ghost"
                aria-label="Pratinjau soal"
                @click="showPreview(question)"
              />
            </div>
            <UButton
              class="mt-3 w-full"
              size="sm"
              :disabled="exam.status === 'PUBLISHED' || selectedIds().has(question.id)"
              @click="addQuestion(question)"
            >
              {{ selectedIds().has(question.id) ? 'Sudah ditambahkan' : 'Tambahkan' }}
            </UButton>
          </div>
          <UPagination
            v-if="bankPagination.totalPages > 1"
            v-model:page="bankPagination.page"
            :total="bankPagination.total"
            :items-per-page="bankPagination.pageSize"
            @update:page="loadQuestionBank"
          />
        </div>
      </div>
    </AppCard>

    <UModal
      v-model:open="isPreviewOpen"
      title="Pratinjau soal"
      :ui="{ content: 'bg-translucent' }"
    >
      <template #body>
        <QuestionPreview
          v-if="previewQuestion"
          :question="previewQuestion"
        />
      </template>
    </UModal>

    <UModal
      v-model:open="isPublicationModalOpen"
      :title="publicationAction === 'publish' ? 'Publikasikan ujian?' : 'Batalkan publikasi ujian?'"
    >
      <template #body>
        <div class="space-y-4">
          <p class="text-sm text-muted">
            {{ publicationAction === 'publish'
              ? 'Ujian akan dapat diakses peserta dan pengaturan serta daftar soalnya tidak dapat diubah sampai publikasi dibatalkan.'
              : 'Ujian tidak akan dapat diakses untuk percobaan baru. Ujian kembali menjadi draf dan dapat diubah.' }}
          </p>
          <UAlert
            v-if="publicationProblems.length"
            color="error"
            title="Ujian belum dapat dipublikasikan"
            role="alert"
          >
            <ul class="list-disc space-y-1 pl-5 text-sm">
              <li
                v-for="problem in publicationProblems"
                :key="problem"
              >
                {{ problem }}
              </li>
            </ul>
          </UAlert>
          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="ghost"
              @click="isPublicationModalOpen = false"
            >
              Batal
            </UButton>
            <UButton
              :loading="isPublishing"
              @click="confirmPublication"
            >
              {{ publicationAction === 'publish' ? 'Publikasikan' : 'Batalkan publikasi' }}
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </section>
</template>
