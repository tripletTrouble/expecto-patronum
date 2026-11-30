<script setup lang="ts">
import { isEditableQuestionType } from '../../../components/teacher/questions/question-editor-utils'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Bank soal - Expecto Patronum' })

type Category = { id: string, name: string }
type Question = {
  id: string
  categoryId: string
  type: 'SINGLE' | 'MULTIPLE' | 'MATCHING' | 'TRUE_FALSE'
  bodyText: string
  points: number
  explanation: string | null
  options: Array<{ text: string, isCorrect: boolean, side?: string | null, matchKey?: string | null }>
  updatedAt: string
}
type QuestionResponse = {
  data: Question[]
  pagination: { page: number, pageSize: number, total: number, totalPages: number }
}
type CategoryResponse = { data: Category[] }

const questions = ref<Question[]>([])
const categories = ref<Category[]>([])
const isLoading = ref(true)
const errorMessage = ref('')
const search = ref('')
const type = ref<string | undefined>(undefined)
const categoryId = ref<string | undefined>(undefined)
const pagination = ref<QuestionResponse['pagination']>({ page: 1, pageSize: 20, total: 0, totalPages: 0 })
const deletingQuestion = ref<Question | null>(null)
const previewingQuestion = ref<Question | null>(null)
const isDeleteModalOpen = ref(false)
const isPreviewModalOpen = ref(false)
const isDeleting = ref(false)
let requestGeneration = 0

function errorMessageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

function categoryName(id: string) {
  return categories.value.find(category => category.id === id)?.name ?? 'Kategori tidak ditemukan'
}

function typeLabel(value: string) {
  if (value === 'MULTIPLE') return 'Pilihan ganda'
  if (value === 'MATCHING') return 'Mencocokkan'
  if (value === 'TRUE_FALSE') return 'Benar atau Salah'
  return 'Pilihan tunggal'
}

function resetPage() {
  if (pagination.value.page !== 1) pagination.value.page = 1
}

function updatePage(page: number) {
  pagination.value.page = page
  void loadQuestions()
}

async function loadQuestions() {
  const generation = ++requestGeneration
  isLoading.value = true
  errorMessage.value = ''
  const page = pagination.value.page
  const query = {
    search: search.value.trim() || undefined,
    type: type.value,
    categoryId: categoryId.value,
    page,
    pageSize: pagination.value.pageSize,
  }
  try {
    const [questionResponse, categoryResponse] = await Promise.all([
      useRequestFetch()<QuestionResponse>('/api/teacher/questions', { query }),
      useRequestFetch()<CategoryResponse>('/api/teacher/categories'),
    ])
    if (generation !== requestGeneration) return
    questions.value = questionResponse.data.filter(question => isEditableQuestionType(question.type))
    pagination.value = questionResponse.pagination
    categories.value = categoryResponse.data
  }
  catch (error: unknown) {
    if (generation === requestGeneration) {
      errorMessage.value = errorMessageFrom(error, 'Bank soal belum dapat dimuat. Silakan coba lagi.')
    }
  }
  finally {
    if (generation === requestGeneration) isLoading.value = false
  }
}

function previewQuestion(question: Question) {
  previewingQuestion.value = question
  isPreviewModalOpen.value = true
}

function requestDelete(question: Question) {
  deletingQuestion.value = question
  isDeleteModalOpen.value = true
}

async function confirmDelete() {
  if (!deletingQuestion.value) return
  const question = deletingQuestion.value
  isDeleting.value = true
  try {
    await $fetch(`/api/teacher/questions/${question.id}`, { method: 'DELETE' })
    isDeleteModalOpen.value = false
    deletingQuestion.value = null
    await loadQuestions()
    if (pagination.value.totalPages > 0 && pagination.value.page > pagination.value.totalPages) {
      pagination.value.page = pagination.value.totalPages
      await loadQuestions()
    }
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(error, 'Soal belum dapat dihapus. Silakan coba lagi.')
  }
  finally {
    isDeleting.value = false
  }
}

watch([search, type, categoryId], () => {
  resetPage()
  void loadQuestions()
})
await loadQuestions()
</script>

<template>
  <section class="space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-sm text-indigo-200">
          Bank soal
        </p>
        <h1 class="text-2xl font-semibold text-white">
          Soal saya
        </h1>
      </div>
      <UButton
        to="/teacher/questions/new"
        icon="i-lucide-plus"
      >
        Buat soal
      </UButton>
    </div>

    <AppCard>
      <div class="grid gap-3 md:grid-cols-[minmax(0,1fr)_12rem_14rem]">
        <UInput
          v-model="search"
          icon="i-lucide-search"
          placeholder="Cari isi soal"
          aria-label="Cari isi soal"
        />
        <USelect
          v-model="type"
          :items="[
            { label: 'Semua jenis', value: undefined },
            { label: 'Pilihan tunggal', value: 'SINGLE' },
            { label: 'Pilihan ganda', value: 'MULTIPLE' },
            { label: 'Mencocokkan', value: 'MATCHING' },
            { label: 'Benar atau Salah', value: 'TRUE_FALSE' },
          ]"
          placeholder="Semua jenis"
          aria-label="Filter jenis soal"
        />
        <USelect
          v-model="categoryId"
          :items="[
            { label: 'Semua kategori', value: undefined },
            ...categories.map(category => ({ label: category.name, value: category.id })),
          ]"
          placeholder="Semua kategori"
          aria-label="Filter kategori"
        />
      </div>
    </AppCard>

    <UAlert
      v-if="errorMessage"
      color="error"
      variant="soft"
      :description="errorMessage"
      role="alert"
    />
    <div
      v-if="isLoading"
      class="grid gap-4 md:grid-cols-2"
      aria-label="Memuat soal"
    >
      <USkeleton
        v-for="index in 4"
        :key="index"
        class="h-40 rounded-xl bg-translucent"
      />
    </div>
    <AppCard
      v-else-if="questions.length === 0"
      class="text-center"
    >
      <UIcon
        name="i-lucide-file-question"
        class="mx-auto mb-3 size-8 text-indigo-200"
        aria-hidden="true"
      />
      <p class="font-medium text-white">
        {{ search.trim() || type || categoryId ? 'Soal tidak ditemukan' : 'Belum ada soal' }}
      </p>
      <p class="mt-1 text-sm text-indigo-200">
        {{ search.trim() || type || categoryId ? 'Coba ubah filter pencarian.' : 'Buat soal pertama untuk mengisi bank soal.' }}
      </p>
    </AppCard>
    <div
      v-else
      class="grid gap-4 md:grid-cols-2"
    >
      <AppCard
        v-for="question in questions"
        :key="question.id"
        class="flex min-w-0 flex-col gap-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 space-y-2">
            <div class="flex flex-wrap gap-2 text-xs text-indigo-200">
              <span class="rounded-full bg-indigo-400/20 px-2 py-1">{{ typeLabel(question.type) }}</span>
              <span class="rounded-full bg-white/10 px-2 py-1">{{ categoryName(question.categoryId) }}</span>
            </div>
            <p class="line-clamp-3 text-white">
              {{ question.bodyText }}
            </p>
          </div>
          <UDropdownMenu
            :items="[[
              { label: 'Pratinjau', icon: 'i-lucide-eye', onSelect: () => previewQuestion(question) },
              { label: 'Ubah', icon: 'i-lucide-pencil', to: `/teacher/questions/${question.id}/edit` },
              { label: 'Hapus', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => requestDelete(question) },
            ]]"
          >
            <UButton
              color="neutral"
              variant="ghost"
              icon="i-lucide-ellipsis-vertical"
              aria-label="Aksi soal"
            />
          </UDropdownMenu>
        </div>
        <div class="mt-auto flex items-center justify-between text-sm text-indigo-200">
          <span>{{ question.points }} poin maksimal</span>
          <NuxtLink
            :to="`/teacher/questions/${question.id}/edit`"
            class="font-medium text-cyan-200 hover:text-white"
          >
            Ubah soal
          </NuxtLink>
        </div>
      </AppCard>
    </div>

    <UModal
      v-model:open="isPreviewModalOpen"
      title="Pratinjau soal"
      :ui="{ content: 'bg-translucent' }"
    >
      <template #body>
        <div
          v-if="previewingQuestion"
          class="space-y-5"
        >
          <div class="flex flex-wrap gap-2 text-xs text-indigo-200">
            <span class="rounded-full bg-indigo-400/20 px-2 py-1">
              {{ typeLabel(previewingQuestion.type) }}
            </span>
            <span class="rounded-full bg-white/10 px-2 py-1">
              {{ categoryName(previewingQuestion.categoryId) }}
            </span>
            <span class="rounded-full bg-white/10 px-2 py-1">
              {{ previewingQuestion.points }} poin
            </span>
          </div>
          <p class="whitespace-pre-wrap text-white">
            {{ previewingQuestion.bodyText }}
          </p>
          <div class="space-y-2">
            <p class="text-sm font-medium text-indigo-200">
              Pilihan jawaban
            </p>
            <ul class="list-inside list-disc space-y-1 text-white">
              <li
                v-for="(option, index) in previewingQuestion.options"
                :key="`${option.text}-${index}`"
              >
                {{ option.text }}
              </li>
            </ul>
          </div>
          <p
            v-if="previewingQuestion.explanation"
            class="rounded-lg bg-white/5 p-3 text-sm text-indigo-100"
          >
            {{ previewingQuestion.explanation }}
          </p>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="isDeleteModalOpen"
      title="Hapus soal"
    >
      <template #body>
        <p class="text-sm text-gray-600 dark:text-gray-300">
          Yakin ingin menghapus soal ini? Soal tidak akan tampil lagi di bank soal.
        </p>
      </template>
      <template #footer>
        <UButton
          color="neutral"
          variant="ghost"
          @click="isDeleteModalOpen = false"
        >
          Batal
        </UButton>
        <UButton
          color="error"
          :loading="isDeleting"
          @click="confirmDelete"
        >
          Hapus soal
        </UButton>
      </template>
    </UModal>

    <div
      v-if="!isLoading && questions.length > 0 && pagination.totalPages > 1"
      class="flex justify-center"
    >
      <UPagination
        v-model:page="pagination.page"
        :total="pagination.total"
        :items-per-page="pagination.pageSize"
        @update:page="updatePage"
      />
    </div>
  </section>
</template>
