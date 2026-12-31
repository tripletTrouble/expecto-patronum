<script setup lang="ts">
import QuestionPreview from '../../../components/teacher/questions/QuestionPreview.vue'
import QuestionEditor from '../../../components/teacher/questions/QuestionEditor.vue'
import { createSanitizer } from '#shared/question-validation'
import {
  isEditableQuestionType,
  questionEditTitle,
  questionEditorTitle,
  questionTypeLabel,
} from '../../../components/teacher/questions/question-editor-utils'
import type {
  EditableQuestionType,
  QuestionForm,
  QuestionSubmitIntent,
  SavedQuestion,
} from '../../../components/teacher/questions/question-editor-utils'
import {
  categoryModalTitle,
  defaultCategoryParent,
  flattenCategoryOptions,
  getCategoryPath,
  hideCollapsedCategoryOptions,
} from '../../../utils/category-tree'
import { renderRichText } from '../../../utils/rich-text-renderer'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Workspace - Expecto Patronum' })

type Category = {
  id: string
  name: string
  parentId: string | null
  createdAt: string
  questionCount: number
  childCount: number
}
type Question = {
  id: string
  categoryId: string | null
  type: 'SINGLE' | 'MULTIPLE' | 'MATCHING' | 'TRUE_FALSE'
  body: string
  bodyText: string
  points: number
  explanation: string | null
  options: Array<{
    text: string
    isCorrect: boolean
    side?: string | null
    matchKey?: string | null
  }>
  updatedAt: string
}
type QuestionResponse = {
  data: Question[]
  pagination: {
    page: number
    pageSize: number
    total: number
    totalPages: number
  }
}
type CategoryResponse = { data: Category[] }

const categories = ref<Category[]>([])
const questions = ref<Question[]>([])
const selectedCategoryId = ref<string | undefined>(undefined)
const search = ref('')
const type = ref<string | undefined>(undefined)
const isLoading = ref(true)
const errorMessage = ref('')
const actionError = ref('')
const pagination = ref<QuestionResponse['pagination']>({
  page: 1,
  pageSize: 20,
  total: 0,
  totalPages: 0,
})
const deletingQuestion = ref<Question | null>(null)
const previewingQuestion = ref<Question | null>(null)
const isDeleteQuestionModalOpen = ref(false)
const isPreviewModalOpen = ref(false)
const isDeletingQuestion = ref(false)
const categoryName = ref('')
const categoryParentId = ref<string | null>(null)
const editingCategory = ref<Category | null>(null)
const deletingCategory = ref<Category | null>(null)
const isCategoryModalOpen = ref(false)
const isDeleteCategoryModalOpen = ref(false)
const isSavingCategory = ref(false)
const isDeletingCategory = ref(false)
const isCreateQuestionDrawerOpen = ref(false)
const isCreatingQuestion = ref(false)
const createQuestionError = ref('')
const createQuestionEditorKey = ref(0)
const createQuestionDefaultCategoryId = ref('')
const createQuestionDefaultType = ref<EditableQuestionType>('SINGLE')
const isEditQuestionDrawerOpen = ref(false)
const editingQuestion = ref<SavedQuestion | null>(null)
const isUpdatingQuestion = ref(false)
const editQuestionError = ref('')
const editQuestionEditorKey = ref(0)
const collapsedCategoryIds = ref<Set<string>>(new Set())
let requestGeneration = 0

const dateFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' })
const config = useRuntimeConfig()
const questionSanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
const isMutationInProgress = computed(() =>
  isSavingCategory.value
  || isDeletingCategory.value
  || isCreatingQuestion.value
  || isUpdatingQuestion.value
  || isDeletingQuestion.value,
)
const mutationLabel = computed(() =>
  isSavingCategory.value || isCreatingQuestion.value || isUpdatingQuestion.value
    ? 'Menyimpan perubahan...'
    : isDeletingCategory.value || isDeletingQuestion.value
      ? 'Menghapus...'
      : 'Memproses...',
)

const categoryPath = computed(() =>
  getCategoryPath(categories.value, selectedCategoryId.value),
)
const categoryDialogTitle = computed(() =>
  categoryModalTitle(categoryPath.value, Boolean(editingCategory.value)),
)
const currentCategory = computed(() =>
  categories.value.find(category => category.id === selectedCategoryId.value),
)
const currentParentCategory = computed(() =>
  currentCategory.value?.parentId
    ? categories.value.find(
        category => category.id === currentCategory.value?.parentId,
      )
    : undefined,
)
const categoryTree = computed(() =>
  flattenCategoryOptions(categories.value).map(category => ({
    ...category,
    questionCount:
      categories.value.find(item => item.id === category.id)?.questionCount
      ?? 0,
  })),
)
const visibleCategoryTree = computed(() =>
  hideCollapsedCategoryOptions(categoryTree.value, collapsedCategoryIds.value),
)
const collapsibleCategoryIds = computed(
  () =>
    new Set(
      categories.value
        .filter(category => category.parentId)
        .map(category => category.parentId as string),
    ),
)
const createQuestionTitle = computed(() =>
  questionEditorTitle(categoryPath.value.map(category => category.name)),
)
const editQuestionCategoryPath = computed(() =>
  getCategoryPath(categories.value, editingQuestion.value?.categoryId),
)
const editQuestionTitle = computed(() =>
  questionEditTitle(
    editQuestionCategoryPath.value.map(category => category.name),
  ),
)
function errorMessageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (
      (error.data as { message?: string } | undefined)?.message ?? fallback
    )
  return fallback
}

function formatDate(value: string) {
  return dateFormatter.format(new Date(value))
}

function questionBodyHtml(question: Question) {
  return renderRichText(questionSanitizer.body(question.body))
}

function currentCategoryName() {
  return (
    categories.value.find(
      category => category.id === selectedCategoryId.value,
    )?.name ?? ''
  )
}

function openCreateQuestion() {
  createQuestionError.value = ''
  createQuestionDefaultCategoryId.value = selectedCategoryId.value ?? ''
  createQuestionDefaultType.value = 'SINGLE'
  createQuestionEditorKey.value += 1
  isCreateQuestionDrawerOpen.value = true
}

function toSavedQuestion(question: Question): SavedQuestion {
  return {
    id: question.id,
    categoryId: question.categoryId ?? '',
    type: question.type,
    body: question.body,
    explanation: question.explanation,
    options: question.options.map((option, index) => ({
      ...option,
      id: `${question.id}-option-${index}`,
    })),
  }
}

function currentEditQuestionName() {
  return editQuestionCategoryPath.value.at(-1)?.name ?? ''
}

function openEditQuestion(question: Question) {
  editQuestionError.value = ''
  editingQuestion.value = toSavedQuestion(question)
  editQuestionEditorKey.value += 1
  isEditQuestionDrawerOpen.value = true
}

async function createQuestion(input: QuestionForm, intent: QuestionSubmitIntent = 'save') {
  if (isCreatingQuestion.value) return
  isCreatingQuestion.value = true
  createQuestionError.value = ''
  try {
    await $fetch('/api/teacher/questions', { method: 'POST', body: input })
  }
  catch (error: unknown) {
    createQuestionError.value = errorMessageFrom(
      error,
      'Soal belum dapat disimpan. Silakan periksa kembali isian Anda.',
    )
    isCreatingQuestion.value = false
    return
  }

  if (intent === 'saveAndCreate') {
    createQuestionDefaultCategoryId.value = input.categoryId
    createQuestionDefaultType.value = input.type
    createQuestionEditorKey.value += 1
  }
  else {
    isCreateQuestionDrawerOpen.value = false
  }

  try {
    await Promise.all([loadCategories(), loadQuestions()])
  }
  catch {
    const refreshMessage = 'Soal tersimpan, tetapi daftar soal belum dapat diperbarui. Silakan muat ulang.'
    if (intent === 'saveAndCreate') createQuestionError.value = refreshMessage
    else errorMessage.value = refreshMessage
  }
  finally {
    isCreatingQuestion.value = false
  }
}

async function updateQuestion(input: QuestionForm) {
  if (!editingQuestion.value) return
  isUpdatingQuestion.value = true
  editQuestionError.value = ''
  try {
    await $fetch(`/api/teacher/questions/${editingQuestion.value.id}`, {
      method: 'PATCH',
      body: input,
    })
    isEditQuestionDrawerOpen.value = false
    editingQuestion.value = null
    await Promise.all([loadCategories(), loadQuestions()])
  }
  catch (error: unknown) {
    editQuestionError.value = errorMessageFrom(
      error,
      'Soal belum dapat disimpan. Silakan periksa kembali isian Anda.',
    )
  }
  finally {
    isUpdatingQuestion.value = false
  }
}

function selectCategory(categoryId?: string) {
  selectedCategoryId.value = categoryId
  pagination.value.page = 1
  void loadQuestions()
}

function toggleCategory(categoryId: string) {
  if (!collapsibleCategoryIds.value.has(categoryId)) return
  const next = new Set(collapsedCategoryIds.value)
  if (next.has(categoryId)) next.delete(categoryId)
  else next.add(categoryId)
  collapsedCategoryIds.value = next
}

async function loadCategories() {
  const response = await useRequestFetch()<CategoryResponse>(
    '/api/teacher/categories',
  )
  categories.value = response.data
}

async function loadQuestions() {
  const generation = ++requestGeneration
  isLoading.value = true
  errorMessage.value = ''
  try {
    const response = await useRequestFetch()<QuestionResponse>(
      '/api/teacher/questions',
      {
        query: {
          search: search.value.trim() || undefined,
          type: type.value,
          categoryId: selectedCategoryId.value,
          page: pagination.value.page,
          pageSize: pagination.value.pageSize,
        },
      },
    )
    if (generation !== requestGeneration) return
    questions.value = response.data.filter(question =>
      isEditableQuestionType(question.type),
    )
    pagination.value = response.pagination
  }
  catch (error: unknown) {
    if (generation === requestGeneration)
      errorMessage.value = errorMessageFrom(
        error,
        'Workspace belum dapat dimuat. Silakan coba lagi.',
      )
  }
  finally {
    if (generation === requestGeneration) isLoading.value = false
  }
}

async function loadWorkspace() {
  isLoading.value = true
  errorMessage.value = ''
  try {
    await Promise.all([loadCategories(), loadQuestions()])
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(
      error,
      'Workspace belum dapat dimuat. Silakan coba lagi.',
    )
  }
  finally {
    isLoading.value = false
  }
}

function openCreateCategory() {
  actionError.value = ''
  editingCategory.value = null
  categoryName.value = ''
  categoryParentId.value = defaultCategoryParent(selectedCategoryId.value)
  isCategoryModalOpen.value = true
}

function openRenameCategory(category: Category) {
  actionError.value = ''
  editingCategory.value = category
  categoryName.value = category.name
  categoryParentId.value = category.parentId
  isCategoryModalOpen.value = true
}

async function saveCategory() {
  isSavingCategory.value = true
  actionError.value = ''
  try {
    if (editingCategory.value) {
      await $fetch(`/api/teacher/categories/${editingCategory.value.id}`, {
        method: 'PATCH',
        body: { name: categoryName.value, parentId: categoryParentId.value },
      })
    }
    else {
      await $fetch('/api/teacher/categories', {
        method: 'POST',
        body: { name: categoryName.value, parentId: categoryParentId.value },
      })
    }
    isCategoryModalOpen.value = false
    await loadCategories()
  }
  catch (error: unknown) {
    actionError.value = errorMessageFrom(
      error,
      'Kategori belum dapat disimpan. Silakan coba lagi.',
    )
  }
  finally {
    isSavingCategory.value = false
  }
}

function requestDeleteCategory(category: Category) {
  actionError.value = ''
  deletingCategory.value = category
  isDeleteCategoryModalOpen.value = true
}

async function confirmDeleteCategory() {
  if (!deletingCategory.value) return
  const category = deletingCategory.value
  isDeleteCategoryModalOpen.value = false
  isDeletingCategory.value = true
  try {
    await $fetch(`/api/teacher/categories/${category.id}`, {
      method: 'DELETE',
    })
    if (selectedCategoryId.value === category.id)
      selectedCategoryId.value = undefined
    await Promise.all([loadCategories(), loadQuestions()])
  }
  catch (error: unknown) {
    actionError.value = errorMessageFrom(
      error,
      'Kategori belum dapat dihapus. Silakan coba lagi.',
    )
  }
  finally {
    isDeletingCategory.value = false
    deletingCategory.value = null
  }
}

function previewQuestion(question: Question) {
  previewingQuestion.value = question
  isPreviewModalOpen.value = true
}

function requestDeleteQuestion(question: Question) {
  deletingQuestion.value = question
  isDeleteQuestionModalOpen.value = true
}

async function confirmDeleteQuestion() {
  if (!deletingQuestion.value) return
  isDeletingQuestion.value = true
  try {
    await $fetch(`/api/teacher/questions/${deletingQuestion.value.id}`, {
      method: 'DELETE',
    })
    isDeleteQuestionModalOpen.value = false
    deletingQuestion.value = null
    await loadQuestions()
    if (
      pagination.value.totalPages > 0
      && pagination.value.page > pagination.value.totalPages
    ) {
      pagination.value.page = pagination.value.totalPages
      await loadQuestions()
    }
  }
  catch (error: unknown) {
    actionError.value = errorMessageFrom(
      error,
      'Soal belum dapat dihapus. Silakan coba lagi.',
    )
  }
  finally {
    isDeletingQuestion.value = false
  }
}

function updatePage(page: number) {
  pagination.value.page = page
  void loadQuestions()
}

watch([search, type], () => {
  pagination.value.page = 1
  void loadQuestions()
})

await loadWorkspace()
</script>

<!-- Question bodies are sanitized before rendering rich text and LaTeX. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <section
    class="app-shell min-h-full"
    :aria-busy="isMutationInProgress"
  >
    <div
      v-if="isMutationInProgress"
      class="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-6 backdrop-blur-sm"
      role="status"
      aria-live="polite"
      :aria-label="mutationLabel"
    >
      <div class="flex items-center gap-3 rounded-xl border border-white/15 bg-slate-950/90 px-5 py-4 text-sm font-medium text-white shadow-2xl">
        <UIcon
          name="i-lucide-loader-circle"
          class="size-5 animate-spin text-cyan-300"
          aria-hidden="true"
        />
        {{ mutationLabel }}
      </div>
    </div>
    <div class="mx-auto max-w-6xl space-y-8">
      <div
        class="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between"
      >
        <div>
          <h1 class="text-2xl font-semibold tracking-tight sm:text-3xl">
            Workspace
          </h1>
          <p class="mt-2 text-sm text-[var(--app-shell-muted)]">
            Kelola kategori dan pertanyaan dalam satu tempat.
          </p>
        </div>
      </div>

      <UAlert
        v-if="actionError"
        color="error"
        variant="soft"
        :description="actionError"
        role="alert"
      />
      <UAlert
        v-if="errorMessage"
        color="error"
        variant="soft"
        :description="errorMessage"
        role="alert"
      />

      <section
        aria-labelledby="structure-heading"
        class="rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 sm:p-5"
      >
        <div
          class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"
        >
          <div>
            <div
              class="mb-2 flex flex-wrap items-center gap-2 text-sm text-[var(--app-shell-muted)]"
              aria-label="Lokasi workspace"
            >
              <button
                type="button"
                class="inline-flex items-center gap-2 font-semibold text-[var(--app-shell-text)] hover:text-primary"
                @click="selectCategory()"
              >
                <UIcon
                  name="i-lucide-house"
                  class="size-4"
                  aria-hidden="true"
                />
                My Workspace
              </button>
              <template
                v-for="category in categoryPath"
                :key="category.id"
              >
                <UIcon
                  name="i-lucide-chevron-right"
                  class="size-4"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  class="hover:text-primary"
                  @click="selectCategory(category.id)"
                >
                  {{ category.name }}
                </button>
              </template>
            </div>
            <p class="mt-1 text-xs text-[var(--app-shell-muted)]">
              Pilih folder untuk membuka subkategori dan soalnya.
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <UButton
              color="primary"
              variant="soft"
              size="sm"
              icon="i-lucide-folder-plus"
              @click="openCreateCategory"
            >
              Kategori baru
            </UButton>
            <UButton
              v-if="currentCategory"
              color="neutral"
              variant="soft"
              size="sm"
              icon="i-lucide-arrow-up"
              @click="selectCategory(currentParentCategory?.id)"
            >
              Naik ke {{ currentParentCategory?.name ?? "Kategori utama" }}
            </UButton>
          </div>
        </div>
        <div
          v-if="categoryTree.length"
          class="mt-4 grid gap-1"
          role="list"
          aria-label="Daftar hierarki kategori"
        >
          <div
            v-for="category in visibleCategoryTree"
            :key="category.id"
            role="listitem"
            class="flex min-w-0 items-center gap-1 rounded-lg text-left text-sm transition hover:bg-[var(--app-shell-bg)]"
            :class="
              selectedCategoryId === category.id
                ? 'bg-primary/10 text-[var(--app-shell-text)] ring-1 font-semibold ring-primary/30'
                : 'text-[var(--app-shell-text)]'
            "
            :style="{ paddingLeft: `${0.75 + category.depth * 1.25}rem` }"
          >
            <button
              v-if="collapsibleCategoryIds.has(category.id)"
              type="button"
              class="grid size-7 shrink-0 place-items-center rounded-md text-[var(--app-shell-muted)] hover:bg-[var(--app-shell-bg)]"
              :aria-label="`${collapsedCategoryIds.has(category.id) ? 'Buka' : 'Tutup'} subkategori ${category.name}`"
              :aria-expanded="!collapsedCategoryIds.has(category.id)"
              @click.stop="toggleCategory(category.id)"
            >
              <UIcon
                :name="collapsedCategoryIds.has(category.id) ? 'i-lucide-chevron-right' : 'i-lucide-chevron-down'"
                class="size-4"
                aria-hidden="true"
              />
            </button>
            <span
              v-else
              class="size-7 shrink-0"
              aria-hidden="true"
            />
            <button
              type="button"
              class="flex min-w-0 flex-1 items-center gap-2 px-1 py-2 text-left"
              :aria-current="
                selectedCategoryId === category.id ? 'page' : undefined
              "
              @click="selectCategory(category.id)"
            >
              <UIcon
                :name="
                  selectedCategoryId === category.id
                    ? 'i-lucide-folder-open'
                    : 'i-lucide-folder'
                "
                class="size-4 shrink-0 text-[var(--app-shell-muted)]"
                aria-hidden="true"
              />
              <span class="truncate">{{ category.name }}</span>
              <span class="ml-auto shrink-0 text-xs text-[var(--app-shell-muted)]">{{
                category.questionCount
              }}</span>
            </button>
            <UDropdownMenu
              :items="[
                [
                  {
                    label: 'Ubah nama',
                    icon: 'i-lucide-pencil',
                    onSelect: () =>
                      openRenameCategory(
                        categories.find((item) => item.id === category.id)!,
                      ),
                  },
                  {
                    label: 'Hapus',
                    icon: 'i-lucide-trash-2',
                    color: 'error',
                    onSelect: () =>
                      requestDeleteCategory(
                        categories.find((item) => item.id === category.id)!,
                      ),
                  },
                ],
              ]"
            >
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-ellipsis-vertical"
                :aria-label="`Aksi kategori ${category.name}`"
                @click.stop
              />
            </UDropdownMenu>
          </div>
        </div>
        <p
          v-else
          class="mt-4 rounded-lg border border-dashed border-[var(--app-shell-border)] px-3 py-4 text-sm text-[var(--app-shell-muted)]"
        >
          Belum ada struktur kategori. Mulai dari kategori utama, lalu tambahkan
          subkategori dari folder tersebut.
        </p>
      </section>

      <section
        v-if="selectedCategoryId"
        aria-labelledby="question-heading"
      >
        <div
          class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <h2
            id="question-heading"
            class="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--app-shell-muted)]"
          >
            Pertanyaan
          </h2>
          <div class="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end">
            <UButton
              v-if="selectedCategoryId"
              color="primary"
              variant="soft"
              icon="i-lucide-file-plus-2"
              class="shrink-0"
              @click="openCreateQuestion"
            >
              Buat pertanyaan
            </UButton>
            <UInput
              v-model="search"
              icon="i-lucide-search"
              placeholder="Cari pertanyaan"
              aria-label="Cari pertanyaan"
              class="min-w-0 flex-1 sm:w-56"
            />
            <USelect
              v-model="type"
              :items="[
                { label: 'Semua jenis', value: undefined },
                { label: 'Pilihan ganda', value: 'SINGLE' },
                { label: 'Pilihan ganda complex', value: 'MULTIPLE' },
                { label: 'Mencocokkan', value: 'MATCHING' },
                { label: 'Benar atau Salah', value: 'TRUE_FALSE' },
              ]"
              placeholder="Jenis"
              aria-label="Filter jenis pertanyaan"
              class="w-36"
            />
          </div>
        </div>
        <div
          v-if="isLoading"
          class="divide-y divide-[var(--app-shell-border)] rounded-xl border border-[var(--app-shell-border)]"
          aria-label="Memuat pertanyaan"
        >
          <USkeleton
            v-for="index in 3"
            :key="index"
            class="h-16 rounded-none bg-[var(--app-shell-surface)]"
          />
        </div>
        <div
          v-else-if="questions.length"
          class="divide-y divide-[var(--app-shell-border)] rounded-xl border border-[var(--app-shell-border)]"
        >
          <div
            v-for="question in questions"
            :key="question.id"
            class="flex items-center gap-3 px-3 py-4 sm:px-4"
          >
            <UBadge
              color="primary"
              variant="soft"
              size="sm"
              class="shrink-0"
            >
              {{ questionTypeLabel(question.type) }}
            </UBadge>
            <button
              type="button"
              class="rich-text-rendered min-w-0 flex-1 truncate text-left text-sm text-[var(--app-shell-text)] hover:text-primary"
              @click="previewQuestion(question)"
            >
              <span
                v-if="question.body"
                v-html="questionBodyHtml(question)"
              />
              <span v-else>Pertanyaan tanpa teks</span>
            </button>
            <span class="hidden shrink-0 text-xs text-[var(--app-shell-muted)] sm:inline">{{
              formatDate(question.updatedAt)
            }}</span>
            <UDropdownMenu
              :items="[
                [
                  {
                    label: 'Pratinjau',
                    icon: 'i-lucide-eye',
                    onSelect: () => previewQuestion(question),
                  },
                  {
                    label: 'Ubah',
                    icon: 'i-lucide-pencil',
                    onSelect: () => openEditQuestion(question),
                  },
                  {
                    label: 'Hapus',
                    icon: 'i-lucide-trash-2',
                    color: 'error',
                    onSelect: () => requestDeleteQuestion(question),
                  },
                ],
              ]"
            >
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-ellipsis-vertical"
                aria-label="Aksi pertanyaan"
              />
            </UDropdownMenu>
          </div>
        </div>
        <div
          v-else
          class="rounded-xl border border-dashed border-[var(--app-shell-border)] px-5 py-10 text-center"
        >
          <UIcon
            name="i-lucide-file-question"
            class="mx-auto size-7 text-[var(--app-shell-muted)]"
            aria-hidden="true"
          />
          <p class="mt-2 font-medium">
            {{
              search.trim() || type
                ? "Pertanyaan tidak ditemukan"
                : "Belum ada pertanyaan"
            }}
          </p>
          <p class="mt-1 text-sm text-[var(--app-shell-muted)]">
            {{
              search.trim() || type
                ? "Coba ubah pencarian atau filter."
                : "Buat soal pertama untuk mengisi workspace."
            }}
          </p>
        </div>
        <div
          v-if="!isLoading && pagination.totalPages > 1"
          class="mt-5 flex justify-center"
        >
          <UPagination
            v-model:page="pagination.page"
            :total="pagination.total"
            :items-per-page="pagination.pageSize"
            @update:page="updatePage"
          />
        </div>
      </section>
    </div>

    <UDrawer
      v-model:open="isCreateQuestionDrawerOpen"
      direction="right"
      :handle="false"
      :handle-only="true"
      :title="createQuestionTitle"
      :description="`Isi pertanyaan dan pilihan jawaban untuk ${currentCategoryName()}.`"
      :close="{ color: 'neutral', variant: 'ghost' }"
      :ui="{ overlay: 'z-40', content: 'z-[60] w-full sm:max-w-2xl lg:max-w-5xl' }"
    >
      <template #body>
        <QuestionEditor
          :key="createQuestionEditorKey"
          :categories="categoryTree.map(category => ({ id: category.id, name: category.label }))"
          :default-category-id="createQuestionDefaultCategoryId"
          :default-type="createQuestionDefaultType"
          :show-category="false"
          :submitting="isCreatingQuestion"
          :server-error="createQuestionError"
          allow-save-and-create
          @submit="createQuestion"
          @cancel="isCreateQuestionDrawerOpen = false"
        />
      </template>
    </UDrawer>

    <UDrawer
      v-model:open="isEditQuestionDrawerOpen"
      direction="right"
      :handle="false"
      :handle-only="true"
      :title="editQuestionTitle"
      :description="`Ubah blok pertanyaan dan opsi untuk ${currentEditQuestionName()}.`"
      :close="{ color: 'neutral', variant: 'ghost' }"
      :ui="{ overlay: 'z-40', content: 'z-[60] w-full sm:max-w-2xl lg:max-w-5xl' }"
      @after:leave="editingQuestion = null"
    >
      <template #body>
        <QuestionEditor
          v-if="editingQuestion"
          :key="editQuestionEditorKey"
          :initial-question="editingQuestion"
          :categories="categoryTree.map(category => ({ id: category.id, name: category.label }))"
          :show-category="false"
          :submitting="isUpdatingQuestion"
          :server-error="editQuestionError"
          submit-label="Simpan perubahan"
          @submit="updateQuestion"
          @cancel="isEditQuestionDrawerOpen = false"
        />
      </template>
    </UDrawer>

    <UModal
      v-model:open="isCategoryModalOpen"
      :title="categoryDialogTitle"
      :ui="{ overlay: 'z-40', content: 'z-[60]' }"
    >
      <template #body>
        <UFormField
          label="Nama kategori"
          name="workspace-category-name"
          required
        >
          <UInput
            v-model="categoryName"
            name="workspace-category-name"
            placeholder="Contoh: Matematika"
            autofocus
            class="w-full"
            @keydown.enter.prevent="saveCategory"
          />
        </UFormField>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="isCategoryModalOpen = false"
          >
            Batal
          </UButton>
          <UButton
            :loading="isSavingCategory"
            :disabled="!categoryName.trim()"
            @click="saveCategory"
          >
            Simpan
          </UButton>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="isDeleteCategoryModalOpen"
      title="Hapus kategori"
      :ui="{ overlay: 'z-40', content: 'z-[60]' }"
    >
      <template #body>
        <p class="text-sm">
          Yakin ingin menghapus kategori “{{ deletingCategory?.name }}”?
        </p>
        <p class="mt-2 text-sm text-muted">
          Kategori yang masih memiliki soal aktif tidak dapat dihapus.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="isDeleteCategoryModalOpen = false"
          >
            Batal
          </UButton>
          <UButton
            color="error"
            @click="confirmDeleteCategory"
          >
            Hapus kategori
          </UButton>
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="isPreviewModalOpen"
      title="Pratinjau soal"
      :ui="{ overlay: 'z-40', content: 'z-[60]' }"
    >
      <template #body>
        <QuestionPreview
          v-if="previewingQuestion"
          :question="previewingQuestion"
          teacher-mode
        />
      </template>
    </UModal>

    <UModal
      v-model:open="isDeleteQuestionModalOpen"
      title="Hapus soal"
      :ui="{ overlay: 'z-40', content: 'z-[60]' }"
    >
      <template #body>
        <p class="text-sm">
          Yakin ingin menghapus soal ini? Soal tidak akan tampil lagi di
          workspace.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            @click="isDeleteQuestionModalOpen = false"
          >
            Batal
          </UButton>
          <UButton
            color="error"
            :loading="isDeletingQuestion"
            @click="confirmDeleteQuestion"
          >
            Hapus soal
          </UButton>
        </div>
      </template>
    </UModal>
  </section>
</template>
<!-- eslint-enable vue/no-v-html -->
