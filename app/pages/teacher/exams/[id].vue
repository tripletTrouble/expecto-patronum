<script setup lang="ts">
import ExamSettingsForm from '../../../components/teacher/exams/ExamSettingsForm.vue'
import type { ExamSettings } from '#shared/exam-settings'
import { examErrorDetails } from '../../../utils/exam-error'

definePageMeta({ layout: 'dashboard' })

type ExamDetail = ExamSettings & { id: string, status: 'DRAFT' | 'PUBLISHED', code: string }
const route = useRoute()
const examId = String(route.params.id)
const exam = ref<ExamDetail | null>(null)
const isLoading = ref(true)
const isSubmitting = ref(false)
const errorMessage = ref('')
const fieldErrors = ref<Record<string, string>>({})

useHead(() => ({ title: `${exam.value?.title ?? 'Ujian'} - Expecto Patronum` }))

function messageFrom(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'data' in error) return (error.data as { message?: string } | undefined)?.message ?? fallback
  return fallback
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
    exam.value = await $fetch<ExamDetail>(`/api/teacher/exams/${examId}`, { method: 'PATCH', body: values })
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

await loadExam()
</script>

<template>
  <section class="mx-auto w-full max-w-3xl space-y-5">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p class="text-sm text-primary">
          Pengaturan ujian
        </p>
        <h1 class="text-2xl font-semibold text-highlighted">
          {{ exam?.status === 'PUBLISHED' ? 'Lihat ujian' : 'Ubah ujian' }}
        </h1>
        <p
          v-if="exam"
          class="mt-1 text-sm text-muted"
        >
          Kode ujian: {{ exam.code }}
        </p>
      </div>
      <UBadge
        v-if="exam"
        :color="exam.status === 'DRAFT' ? 'warning' : 'success'"
        variant="subtle"
      >
        {{ exam.status === 'DRAFT' ? 'Draf' : 'Terpublikasi' }}
      </UBadge>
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
  </section>
</template>
