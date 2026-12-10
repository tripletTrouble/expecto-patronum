<script setup lang="ts">
import ExamSettingsForm from '../../../components/teacher/exams/ExamSettingsForm.vue'
import type { ExamSettings } from '#shared/exam-settings'
import { examErrorDetails } from '../../../utils/exam-error'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Buat ujian - Expecto Patronum' })

const isSubmitting = ref(false)
const errorMessage = ref('')
const fieldErrors = ref<Record<string, string>>({})

async function createExam(values: ExamSettings) {
  isSubmitting.value = true
  errorMessage.value = ''
  fieldErrors.value = {}
  try {
    const exam = await $fetch<{ id: string }>('/api/teacher/exams', { method: 'POST', body: values })
    await navigateTo(`/teacher/exams/${exam.id}`)
  }
  catch (error: unknown) {
    const details = examErrorDetails(error)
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
