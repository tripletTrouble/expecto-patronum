<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import CompactRichTextEditor from '../../editor/CompactRichTextEditor.vue'
import RichTextEditor from '../../editor/RichTextEditor.vue'
import QuestionPreview from './QuestionPreview.vue'
import {
  createEmptyQuestion,
  emptyFieldErrors,
  questionToForm,
  switchQuestionType,
  validateQuestionForm,
  type EditableQuestionType,
  type QuestionFieldErrors,
  type QuestionForm,
  type SavedQuestion,
} from './question-editor-utils'

const props = withDefaults(defineProps<{
  initialQuestion?: SavedQuestion | null
  categories: Array<{ id: string, name: string }>
  submitting?: boolean
  serverError?: string
  submitLabel?: string
}>(), {
  initialQuestion: null,
  submitting: false,
  serverError: '',
  submitLabel: 'Simpan soal',
})

const emit = defineEmits<{
  submit: [value: QuestionForm]
  cancel: []
}>()

const form = reactive<QuestionForm>(createEmptyQuestion())
const errors = ref<QuestionFieldErrors>(emptyFieldErrors())
const isPreviewOpen = ref(false)

function setForm(value: QuestionForm) {
  form.categoryId = value.categoryId
  form.type = value.type
  form.body = value.body
  form.explanation = value.explanation
  form.options = value.options.map(option => ({ ...option }))
  errors.value = emptyFieldErrors()
}

watch(() => props.initialQuestion, (question) => {
  const questionForm = question ? questionToForm(question) : null
  setForm(questionForm ?? createEmptyQuestion())
}, { immediate: true })

function updateType(value: string) {
  if (value !== 'SINGLE' && value !== 'MULTIPLE' && value !== 'MATCHING' && value !== 'TRUE_FALSE') return
  setForm(switchQuestionType(form, value as EditableQuestionType))
}

function addOption() {
  if (form.type === 'MATCHING') {
    addMatchingPair()
    return
  }
  if (form.type === 'TRUE_FALSE' && form.options.length >= 8) return
  form.options.push({ text: '', isCorrect: form.type === 'SINGLE' && form.options.length === 0 })
}

function addMatchingPair() {
  const usedKeys = new Set(form.options.map(option => option.matchKey).filter((key): key is string => Boolean(key)))
  let nextKey = form.options.length / 2 + 1
  while (usedKeys.has(String(nextKey))) nextKey += 1
  const matchKey = String(nextKey)
  form.options.push(
    { text: '', isCorrect: false, side: 'LEFT', matchKey },
    { text: '', isCorrect: false, side: 'RIGHT', matchKey },
  )
}

function removeOption(index: number) {
  if (form.type === 'MATCHING') {
    if (form.options.filter(option => option.side === 'LEFT').length <= 2) return
    form.options.splice(index * 2, 2)
    return
  }
  const minimumOptions = 2
  if (form.options.length <= minimumOptions) return
  const wasCorrect = form.options[index]?.isCorrect
  form.options.splice(index, 1)
  if (form.type === 'SINGLE' && wasCorrect && !form.options.some(option => option.isCorrect) && form.options[0]) {
    form.options[0].isCorrect = true
  }
}

const matchingPairs = computed(() => form.options
  .filter(option => option.side === 'LEFT')
  .map((left, index) => ({ left, right: form.options.find(option => option.side === 'RIGHT' && option.matchKey === left.matchKey), index })))

function setTrueFalse(index: number, value: boolean) {
  if (form.type === 'TRUE_FALSE' && form.options[index]) form.options[index].isCorrect = value
}

function setCorrect(index: number, checked: boolean) {
  if (form.type === 'SINGLE') {
    form.options.forEach((option, optionIndex) => {
      option.isCorrect = optionIndex === index
    })
  }
  else if (form.options[index]) {
    form.options[index].isCorrect = checked
  }
}

function submit() {
  errors.value = emptyFieldErrors()
  const result = validateQuestionForm(form)
  if (!result.success) {
    errors.value = result.errors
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
      variant="soft"
      :description="serverError"
      role="alert"
    />

    <div class="grid gap-5 md:grid-cols-2">
      <UFormField
        label="Jenis soal"
        name="question-type"
        required
        :error="errors.type"
      >
        <USelect
          id="question-type"
          :model-value="form.type"
          :items="[
            { label: 'Pilihan tunggal', value: 'SINGLE' },
            { label: 'Pilihan ganda', value: 'MULTIPLE' },
            { label: 'Mencocokkan', value: 'MATCHING' },
            { label: 'Benar atau Salah', value: 'TRUE_FALSE' },
          ]"
          class="w-full"
          @update:model-value="updateType"
        />
      </UFormField>
      <UFormField
        label="Kategori"
        name="question-category"
        required
        :error="errors.categoryId"
      >
        <USelect
          id="question-category"
          v-model="form.categoryId"
          :items="categories.map(category => ({ label: category.name, value: category.id }))"
          placeholder="Pilih kategori"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      label="Isi pertanyaan"
      name="question-body"
      required
      :error="errors.body"
    >
      <RichTextEditor v-model="form.body" />
    </UFormField>

    <UFormField
      label="Penjelasan"
      name="question-explanation"
      :error="errors.explanation"
      hint="Teks biasa, opsional"
    >
      <UTextarea
        id="question-explanation"
        v-model="form.explanation"
        :rows="4"
        placeholder="Jelaskan jawaban atau pembahasannya"
        class="w-full"
      />
    </UFormField>

    <fieldset class="space-y-3">
      <legend class="mb-1 block text-sm font-medium text-white">
        {{ form.type === 'TRUE_FALSE' ? 'Pernyataan' : form.type === 'MATCHING' ? 'Pasangan' : 'Opsi jawaban' }}
      </legend>
      <p class="text-sm text-indigo-200">
        {{ form.type === 'TRUE_FALSE' ? 'Tentukan apakah setiap pernyataan benar atau salah.' : form.type === 'MATCHING' ? 'Masukkan item kiri dan pasangan kanannya.' : form.type === 'SINGLE' ? 'Pilih satu jawaban yang benar.' : 'Pilih semua jawaban yang benar.' }}
      </p>
      <p
        v-if="form.type === 'TRUE_FALSE' || form.type === 'MATCHING'"
        class="text-sm font-medium text-cyan-200"
        aria-live="polite"
      >
        Skor maksimal: {{ form.type === 'MATCHING' ? matchingPairs.length : form.options.length }}
      </p>
      <p
        v-if="errors.options"
        class="text-sm text-red-300"
        role="alert"
      >
        {{ errors.options }}
      </p>
      <div
        v-if="form.type === 'MATCHING'"
        class="space-y-3"
      >
        <div
          v-for="pair in matchingPairs"
          :key="pair.left.matchKey"
          class="rounded-xl border border-white/16 bg-white/5 p-3"
        >
          <div class="grid gap-3 md:grid-cols-2">
            <div>
              <p class="mb-1 text-xs font-medium uppercase tracking-wide text-indigo-200">
                Kiri {{ pair.index + 1 }}
              </p>
              <CompactRichTextEditor
                v-model="pair.left.text"
                placeholder="Tulis item kiri..."
              />
              <p
                v-if="errors.option[pair.index * 2]"
                class="mt-1 text-sm text-red-300"
                role="alert"
              >
                {{ errors.option[pair.index * 2] }}
              </p>
            </div>
            <div>
              <p class="mb-1 text-xs font-medium uppercase tracking-wide text-indigo-200">
                Kanan {{ pair.index + 1 }}
              </p>
              <CompactRichTextEditor
                v-if="pair.right"
                v-model="pair.right.text"
                placeholder="Tulis pasangan kanan..."
              />
              <p
                v-if="errors.option[pair.index * 2 + 1]"
                class="mt-1 text-sm text-red-300"
                role="alert"
              >
                {{ errors.option[pair.index * 2 + 1] }}
              </p>
            </div>
          </div>
          <UButton
            class="mt-3"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            :disabled="matchingPairs.length <= 2"
            :aria-label="`Hapus pasangan ${pair.index + 1}`"
            @click="removeOption(pair.index)"
          />
        </div>
      </div>
      <div
        v-else
        class="space-y-3"
      >
        <div
          v-for="(option, index) in form.options"
          :key="index"
          class="rounded-xl border border-white/16 bg-white/5 p-3"
        >
          <div class="flex items-start gap-3">
            <div
              v-if="form.type === 'TRUE_FALSE'"
              class="flex shrink-0 rounded-lg border border-white/15 p-1"
              role="group"
              :aria-label="`Nilai pernyataan ${index + 1}`"
            >
              <UButton
                type="button"
                size="sm"
                :color="option.isCorrect ? 'success' : 'neutral'"
                :variant="option.isCorrect ? 'solid' : 'ghost'"
                :aria-pressed="option.isCorrect"
                @click="setTrueFalse(index, true)"
              >
                Benar
              </UButton>
              <UButton
                type="button"
                size="sm"
                :color="!option.isCorrect ? 'error' : 'neutral'"
                :variant="!option.isCorrect ? 'solid' : 'ghost'"
                :aria-pressed="!option.isCorrect"
                @click="setTrueFalse(index, false)"
              >
                Salah
              </UButton>
            </div>
            <label
              v-else
              class="mt-3 flex shrink-0 cursor-pointer items-center gap-2 text-sm text-indigo-100"
            >
              <input
                :name="form.type === 'SINGLE' ? 'correct-option' : `correct-option-${index}`"
                :type="form.type === 'SINGLE' ? 'radio' : 'checkbox'"
                :checked="option.isCorrect"
                :aria-label="`${form.type === 'SINGLE' ? 'Jawaban benar' : 'Jawaban benar'} opsi ${index + 1}`"
                @change="setCorrect(index, ($event.target as HTMLInputElement).checked)"
              >
              <span class="hidden sm:inline">Benar</span>
            </label>
            <div class="min-w-0 flex-1">
              <CompactRichTextEditor v-model="option.text" />
              <p
                v-if="errors.option[index]"
                class="mt-1 text-sm text-red-300"
                role="alert"
              >
                {{ errors.option[index] }}
              </p>
            </div>
            <UButton
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              :disabled="form.options.length <= 2"
              :aria-label="`Hapus ${form.type === 'TRUE_FALSE' ? 'pernyataan' : 'opsi'} ${index + 1}`"
              @click="removeOption(index)"
            />
          </div>
        </div>
      </div>
      <UButton
        type="button"
        icon="i-lucide-plus"
        color="neutral"
        variant="soft"
        :disabled="form.type === 'TRUE_FALSE' && form.options.length >= 8"
        @click="addOption"
      >
        {{ form.type === 'TRUE_FALSE' ? 'Tambah pernyataan' : form.type === 'MATCHING' ? 'Tambah pasangan' : 'Tambah opsi' }}
      </UButton>
    </fieldset>

    <div class="flex flex-col-reverse justify-end gap-3 sm:flex-row">
      <UButton
        type="button"
        color="neutral"
        variant="ghost"
        :disabled="submitting"
        @click="emit('cancel')"
      >
        Batal
      </UButton>
      <UButton
        type="button"
        color="neutral"
        variant="soft"
        icon="i-lucide-eye"
        :disabled="submitting"
        @click="isPreviewOpen = true"
      >
        Pratinjau
      </UButton>
      <UButton
        type="submit"
        :loading="submitting"
      >
        {{ submitLabel }}
      </UButton>
    </div>
  </form>

  <UModal
    v-model:open="isPreviewOpen"
    title="Pratinjau soal"
    :ui="{ content: 'bg-translucent' }"
  >
    <template #body>
      <QuestionPreview
        :question="form"
        teacher-mode
      />
    </template>
  </UModal>
</template>
