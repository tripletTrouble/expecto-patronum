<script setup lang="ts">
import QuestionEditor from '../../../components/teacher/questions/QuestionEditor.vue'
import type { QuestionForm } from '../../../components/teacher/questions/question-editor-utils'
import { flattenCategoryOptions } from '../../../utils/category-tree'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Buat soal - Expecto Patronum' })

type Category = { id: string, name: string, parentId: string | null }
type CategoryResponse = { data: Category[] }

const categories = ref<Category[]>([])
const route = useRoute()
const defaultCategoryId = computed(() => typeof route.query.categoryId === 'string' ? route.query.categoryId : '')
const categoryOptions = computed(() => flattenCategoryOptions(categories.value).map(category => ({ id: category.id, name: category.label })))
const isLoading = ref(true)
const isSubmitting = ref(false)
const errorMessage = ref('')

function errorMessageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error)
    return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
}

async function loadCategories() {
  try {
    categories.value = (await useRequestFetch()<CategoryResponse>('/api/teacher/categories')).data
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(error, 'Kategori belum dapat dimuat. Silakan coba lagi.')
  }
  finally {
    isLoading.value = false
  }
}

async function createQuestion(input: QuestionForm) {
  isSubmitting.value = true
  errorMessage.value = ''
  try {
    await $fetch('/api/teacher/questions', { method: 'POST', body: input })
    await navigateTo('/teacher/questions')
  }
  catch (error: unknown) {
    errorMessage.value = errorMessageFrom(error, 'Soal belum dapat disimpan. Silakan periksa kembali isian Anda.')
  }
  finally {
    isSubmitting.value = false
  }
}

await loadCategories()
</script>

<template>
  <section class="mx-auto w-full max-w-4xl space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-sm text-indigo-200">
          Workspace
        </p>
        <h1 class="text-2xl font-semibold text-white">
          Buat soal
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
        description="Memuat kategori..."
        role="status"
      />
      <QuestionEditor
        v-else
        :categories="categoryOptions"
        :default-category-id="defaultCategoryId"
        :submitting="isSubmitting"
        :server-error="errorMessage"
        @submit="createQuestion"
        @cancel="navigateTo('/teacher/questions')"
      />
    </AppCard>
  </section>
</template>
