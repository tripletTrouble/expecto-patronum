<script setup lang="ts">
import QuestionEditor from '../../../../components/teacher/questions/QuestionEditor.vue'
import { isEditableQuestionType } from '../../../../components/teacher/questions/question-editor-utils'
import type { QuestionForm, SavedQuestion } from '../../../../components/teacher/questions/question-editor-utils'
import { flattenCategoryOptions } from '../../../../utils/category-tree'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Ubah soal - Expecto Patronum' })

type Category = { id: string, name: string, parentId: string | null }
type CategoryResponse = { data: Category[] }

const route = useRoute()
const questionId = String(route.params.id)
const question = ref<SavedQuestion | null>(null)
const categories = ref<Category[]>([])
const categoryOptions = computed(() => flattenCategoryOptions(categories.value).map(category => ({ id: category.id, name: category.label })))
const isLoading = ref(true)
const isSubmitting = ref(false)
const errorMessage = ref('')

function errorMessageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

async function loadQuestion() {
  try {
    const [loadedQuestion, categoryResponse] = await Promise.all([
      useRequestFetch()<SavedQuestion>(`/api/teacher/questions/${questionId}`),
      useRequestFetch()<CategoryResponse>('/api/teacher/categories'),
    ])
    if (!isEditableQuestionType(loadedQuestion.type)) {
      errorMessage.value = 'Jenis soal ini belum dapat diubah melalui editor ini.'
      return
    }
    question.value = loadedQuestion
    categories.value = categoryResponse.data
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(error, 'Soal belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

async function updateQuestion(input: QuestionForm) {
  isSubmitting.value = true
  errorMessage.value = ''
  try {
    await $fetch(`/api/teacher/questions/${questionId}`, { method: 'PATCH', body: input })
    await navigateTo('/teacher/questions')
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(error, 'Soal belum dapat disimpan. Silakan periksa kembali isian Anda.')
  }
  finally {
    isSubmitting.value = false
  }
}

await loadQuestion()
</script>

<template>
  <section class="mx-auto w-full max-w-4xl space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-sm text-indigo-200">
          Workspace
        </p>
        <h1 class="text-2xl font-semibold text-white">
          Ubah soal
        </h1>
      </div>
      <UButton
        to="/teacher/questions"
        color="neutral"
        variant="ghost"
        icon="i-lucide-arrow-left"
      >
        Kembali
      </UButton>
    </div>

    <AppCard>
      <UAlert
        v-if="isLoading"
        color="neutral"
        variant="soft"
        description="Memuat soal..."
        role="status"
      />
      <UAlert
        v-else-if="errorMessage && !question"
        color="error"
        variant="soft"
        :description="errorMessage"
        role="alert"
      />
      <QuestionEditor
        v-else-if="question"
        :initial-question="question"
        :categories="categoryOptions"
        :submitting="isSubmitting"
        :server-error="errorMessage"
        submit-label="Simpan perubahan"
        @submit="updateQuestion"
        @cancel="navigateTo('/teacher/questions')"
      />
    </AppCard>
  </section>
</template>
