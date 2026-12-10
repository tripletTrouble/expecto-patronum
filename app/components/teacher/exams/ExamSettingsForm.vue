<script setup lang="ts">
import { examSettingsSchema } from '#shared/exam-settings'
import type { ExamSettings } from '#shared/exam-settings'

const props = withDefaults(defineProps<{
  initialValues?: Partial<ExamSettings>
  readOnly?: boolean
  submitting?: boolean
  serverError?: string
  serverFieldErrors?: Record<string, string>
}>(), {
  initialValues: () => ({}),
  readOnly: false,
  submitting: false,
  serverError: '',
  serverFieldErrors: () => ({}),
})

const emit = defineEmits<{
  submit: [values: ExamSettings]
  cancel: []
}>()

type FormValues = Omit<ExamSettings, 'description'> & { description: string }

const values = reactive<FormValues>({
  title: props.initialValues.title ?? '',
  description: props.initialValues.description ?? '',
  durationMin: props.initialValues.durationMin ?? 60,
  access: props.initialValues.access ?? 'BOTH',
  shuffleQuestions: props.initialValues.shuffleQuestions ?? true,
  shuffleOptions: props.initialValues.shuffleOptions ?? true,
})
const fieldErrors = ref<Record<string, string>>({})

const accessOptions = [
  { value: 'ACCOUNT_ONLY', label: 'Hanya akun', description: 'Hanya siswa yang masuk ke akun dapat mengikuti ujian.' },
  { value: 'GUEST_ONLY', label: 'Hanya tamu', description: 'Siapa pun dapat mengikuti ujian tanpa akun menggunakan nama mereka.' },
  { value: 'BOTH', label: 'Akun dan tamu', description: 'Siswa dapat masuk dengan akun atau mengikuti sebagai tamu.' },
] as const

function errorFor(field: string) {
  return fieldErrors.value[field] ?? props.serverFieldErrors[field]
}

function submit() {
  fieldErrors.value = {}
  const result = examSettingsSchema.safeParse({ ...values, description: values.description || null })
  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? '')
      if (field && !fieldErrors.value[field]) fieldErrors.value[field] = issue.message
    }
    return
  }
  emit('submit', result.data)
}
</script>

<template>
  <form
    class="space-y-6"
    novalidate
    @submit.prevent="submit"
  >
    <UAlert
      v-if="serverError"
      color="error"
      variant="subtle"
      :description="serverError"
      role="alert"
    />

    <div class="grid gap-5 sm:grid-cols-2">
      <UFormField
        label="Judul ujian"
        name="title"
        :error="errorFor('title')"
        required
        class="sm:col-span-2"
      >
        <UInput
          v-model="values.title"
          :disabled="readOnly"
          class="w-full"
          autocomplete="off"
        />
      </UFormField>

      <UFormField
        label="Deskripsi"
        name="description"
        :error="errorFor('description')"
        hint="Opsional"
        class="sm:col-span-2"
      >
        <UTextarea
          v-model="values.description"
          :disabled="readOnly"
          class="w-full"
          :rows="4"
        />
      </UFormField>

      <UFormField
        label="Durasi (menit)"
        name="durationMin"
        :error="errorFor('durationMin')"
        required
      >
        <UInput
          v-model.number="values.durationMin"
          type="number"
          min="1"
          max="480"
          :disabled="readOnly"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      label="Mode akses"
      name="access"
      :error="errorFor('access')"
      required
    >
      <div class="grid gap-3">
        <label
          v-for="option in accessOptions"
          :key="option.value"
          class="flex cursor-pointer gap-3 rounded-lg border border-default p-4 transition has-checked:border-primary has-checked:bg-primary/5"
          :class="{ 'cursor-not-allowed opacity-60': readOnly }"
        >
          <input
            v-model="values.access"
            type="radio"
            name="access"
            :value="option.value"
            :disabled="readOnly"
            class="mt-1 accent-primary"
          >
          <span>
            <span class="block font-medium text-highlighted">{{ option.label }}</span>
            <span class="mt-1 block text-sm text-muted">{{ option.description }}</span>
          </span>
        </label>
      </div>
    </UFormField>

    <fieldset class="space-y-3">
      <legend class="text-sm font-medium text-highlighted">
        Urutan soal dan pilihan
      </legend>
      <label class="flex min-h-11 items-center gap-3 text-sm text-highlighted">
        <UCheckbox
          v-model="values.shuffleQuestions"
          :disabled="readOnly"
        />
        Acak urutan soal
      </label>
      <label class="flex min-h-11 items-center gap-3 text-sm text-highlighted">
        <UCheckbox
          v-model="values.shuffleOptions"
          :disabled="readOnly"
        />
        Acak urutan pilihan jawaban
      </label>
    </fieldset>

    <div class="flex flex-col-reverse gap-3 border-t border-default pt-5 sm:flex-row sm:justify-end">
      <UButton
        type="button"
        color="neutral"
        variant="outline"
        class="justify-center"
        @click="emit('cancel')"
      >
        Kembali
      </UButton>
      <UButton
        v-if="!readOnly"
        type="submit"
        :loading="submitting"
        class="justify-center"
      >
        Simpan pengaturan
      </UButton>
    </div>
  </form>
</template>
