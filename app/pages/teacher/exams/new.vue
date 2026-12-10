<script setup lang="ts">
import ExamSettingsForm from '../../../components/teacher/exams/ExamSettingsForm.vue'
import type { ExamSettings } from '#shared/exam-settings'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Buat ujian - Expecto Patronum' })

const isSubmitting = ref(false)
const errorMessage = ref('')
const fieldErrors = ref<Record<string, string>>({})

function errorDetails(error: unknown) {
  if (!error || typeof error !== 'object' || !('data' in error)) return { message: 'Ujian belum dapat disimpan. Silakan periksa kembali isian Anda.', fields: {} }
  const data = error.data as { message?: string, data?: { fieldErrors?: Record<string, string[]> } } | undefined
  const fields = Object.fromEntries(Object.entries(data?.data?.fieldErrors ?? {}).map(([key, messages]) => [key, messages[0] ?? 'Data tidak valid']))
  return { message: data?.message ?? 'Ujian belum dapat disimpan. Silakan periksa kembali isian Anda.', fields }
}

async function createExam(values: ExamSettings) {
  isSubmitting.value = true
  errorMessage.value = ''
  fieldErrors.value = {}
  try {
    const exam = await $fetch<{ id: string }>('/api/teacher/exams', { method: 'POST', body: values })
    await navigateTo(`/teacher/exams/${exam.id}`)
  }
  catch (error: unknown) {
    const details = errorDetails(error)
    errorMessage.value = details.message
    fieldErrors.value = details.fields
  }
  finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <section class="mx-auto w-full max-w-3xl space-y-5">
    <div>
      <p class="text-sm text-primary">
        Pengaturan ujian
      </p>
      <h1 class="text-2xl font-semibold text-highlighted">
        Buat ujian
      </h1>
      <p class="mt-1 text-sm text-muted">
        Tentukan aturan dasar sebelum memilih soal.
      </p>
    </div>
    <AppCard>
      <ExamSettingsForm
        :submitting="isSubmitting"
        :server-error="errorMessage"
        :server-field-errors="fieldErrors"
        @submit="createExam"
        @cancel="navigateTo('/teacher/exams')"
      />
    </AppCard>
  </section>
</template>
