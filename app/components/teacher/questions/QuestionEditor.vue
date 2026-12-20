<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

import { createSanitizer, toPlainText } from '#shared/question-validation'
import RichTextEditor from '../../editor/RichTextEditor.vue'
import { renderRichText } from '../../../utils/rich-text-renderer'
import {
  createEmptyQuestion,
  emptyFieldErrors,
  optionEditorTitle,
  optionLabel,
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
  defaultCategoryId?: string
  showCategory?: boolean
  submitting?: boolean
  serverError?: string
  submitLabel?: string
}>(), {
  initialQuestion: null,
  defaultCategoryId: '',
  showCategory: true,
  submitting: false,
  serverError: '',
  submitLabel: 'Simpan soal',
})

const emit = defineEmits<{
  submit: [value: QuestionForm]
  cancel: []
}>()

const form = reactive<QuestionForm>(createEmptyQuestion('SINGLE', props.defaultCategoryId))
const errors = ref<QuestionFieldErrors>(emptyFieldErrors())
const isQuestionEditorOpen = ref(false)
const isOptionEditorOpen = ref(false)
const questionDraft = ref('')
const optionDraft = ref('')
const editingOptionIndex = ref<number | null>(null)

const config = useRuntimeConfig()
const sanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })

const questionPreviewHtml = computed(() => renderRichText(sanitizer.body(form.body)))
const optionPreviewHtml = computed(() => form.options.map(option => renderRichText(sanitizer.option(option.text))))
const hasQuestionContent = computed(() => toPlainText(form.body).length > 0 || /<img\b/i.test(form.body))
const editingOption = computed(() => editingOptionIndex.value === null ? null : form.options[editingOptionIndex.value])
const editingOptionDialogTitle = computed(() => {
  if (editingOptionIndex.value === null || !editingOption.value) return 'Edit opsi'
  return optionEditorTitle(form.type, editingOptionIndex.value, editingOption.value.side)
})

const questionTypeItems = [
  { label: 'Pilihan ganda', value: 'SINGLE', description: 'Satu jawaban benar' },
  { label: 'Pilihan ganda complex', value: 'MULTIPLE', description: 'Beberapa jawaban benar' },
  { label: 'Mencocokkan', value: 'MATCHING', description: 'Dapatkan 1 poin jika semua pasangan benar' },
  { label: 'Benar atau Salah', value: 'TRUE_FALSE', description: 'Dapatkan 1 poin jika semua pernyataan benar' },
]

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
  setForm(questionForm ?? createEmptyQuestion('SINGLE', props.defaultCategoryId))
}, { immediate: true })

function updateType(value: unknown) {
  if (typeof value !== 'string') return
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
  if (form.options.length <= 2) return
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

function openQuestionEditor() {
  questionDraft.value = form.body
  isQuestionEditorOpen.value = true
}

function saveQuestionEditor() {
  form.body = questionDraft.value
  isQuestionEditorOpen.value = false
}

function openOptionEditor(index: number) {
  if (!form.options[index]) return
  editingOptionIndex.value = index
  optionDraft.value = form.options[index].text
  isOptionEditorOpen.value = true
}

function saveOptionEditor() {
  const option = editingOptionIndex.value === null ? undefined : form.options[editingOptionIndex.value]
  if (option) {
    option.text = optionDraft.value
  }
  isOptionEditorOpen.value = false
  editingOptionIndex.value = null
}

function cancelOptionEditor() {
  isOptionEditorOpen.value = false
  editingOptionIndex.value = null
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

<!-- Rich text is sanitized immediately before it is injected into the preview blocks. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <form
    class="app-shell space-y-6"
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

    <div :class="showCategory ? 'grid gap-5 md:grid-cols-2' : 'grid gap-5'">
      <UFormField
        label="Jenis soal"
        name="question-type"
        required
        :error="errors.type"
      >
        <URadioGroup
          id="question-type"
          :model-value="form.type"
          :items="questionTypeItems"
          variant="card"
          color="primary"
          :ui="{ fieldset: 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4', item: 'w-full' }"
          class="w-full"
          @update:model-value="updateType"
        />
      </UFormField>
      <UFormField
        v-if="showCategory"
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

    <div class="grid gap-6 lg:grid-cols-2 lg:items-start">
      <section
        class="flex h-full flex-col rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-4 sm:p-5"
        aria-labelledby="question-block-heading"
      >
        <div class="flex items-center justify-between gap-3">
          <h2
            id="question-block-heading"
            class="text-base font-semibold text-[var(--app-shell-text)]"
          >
            Blok pertanyaan
          </h2>
          <UButton
            type="button"
            color="primary"
            variant="soft"
            icon="i-lucide-pencil"
            @click="openQuestionEditor"
          >
            Edit
          </UButton>
        </div>
        <div
          v-if="hasQuestionContent"
          class="rich-text-rendered mt-4 min-h-24 flex-1 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-bg)] p-4"
          v-html="questionPreviewHtml"
        />
        <p
          v-else
          class="mt-4 flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--app-shell-border)] px-4 py-8 text-center text-sm text-[var(--app-shell-muted)]"
        >
          Belum ada isi pertanyaan. Tekan Edit untuk menulis pertanyaan.
        </p>
        <p
          v-if="errors.body"
          class="mt-2 text-sm text-red-300"
          role="alert"
        >
          {{ errors.body }}
        </p>
      </section>

      <fieldset class="space-y-3">
        <legend class="block text-base font-semibold text-[var(--app-shell-text)]">
          {{ form.type === 'TRUE_FALSE' ? 'Blok pernyataan' : form.type === 'MATCHING' ? 'Blok pasangan' : 'Blok opsi jawaban' }}
        </legend>
        <p class="text-sm text-[var(--app-shell-muted)]">
          {{ form.type === 'TRUE_FALSE' ? 'Tentukan apakah setiap pernyataan benar atau salah.' : form.type === 'MATCHING' ? 'Masukkan item kiri dan pasangan kanannya.' : form.type === 'SINGLE' ? 'Pilih satu jawaban yang benar.' : 'Pilih semua jawaban yang benar.' }}
        </p>
        <p
          v-if="form.type === 'TRUE_FALSE' || form.type === 'MATCHING'"
          class="text-sm font-medium text-primary"
          aria-live="polite"
        >
          Skor maksimal: 1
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
            class="rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
          >
            <div class="grid gap-3 sm:grid-cols-2">
              <div class="rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-bg)] p-3">
                <div class="mb-2 flex items-center justify-between gap-2">
                  <span class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">Kiri {{ pair.index + 1 }}</span>
                  <UButton
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-pencil"
                    :aria-label="`Edit kiri ${pair.index + 1}`"
                    @click="openOptionEditor(form.options.indexOf(pair.left))"
                  />
                </div>
                <div
                  v-if="toPlainText(pair.left.text) || /<img\b/i.test(pair.left.text)"
                  class="rich-text-rendered min-h-12"
                  v-html="optionPreviewHtml[form.options.indexOf(pair.left)]"
                />
                <p
                  v-else
                  class="text-sm text-[var(--app-shell-muted)]"
                >
                  Belum diisi
                </p>
                <p
                  v-if="errors.option[form.options.indexOf(pair.left)]"
                  class="mt-2 text-sm text-red-300"
                  role="alert"
                >
                  {{ errors.option[form.options.indexOf(pair.left)] }}
                </p>
              </div>
              <div class="rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-bg)] p-3">
                <div class="mb-2 flex items-center justify-between gap-2">
                  <span class="text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">Kanan {{ pair.index + 1 }}</span>
                  <UButton
                    v-if="pair.right"
                    type="button"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-pencil"
                    :aria-label="`Edit kanan ${pair.index + 1}`"
                    @click="openOptionEditor(form.options.indexOf(pair.right))"
                  />
                </div>
                <div
                  v-if="pair.right && (toPlainText(pair.right.text) || /<img\b/i.test(pair.right.text))"
                  class="rich-text-rendered min-h-12"
                  v-html="pair.right ? optionPreviewHtml[form.options.indexOf(pair.right)] : ''"
                />
                <p
                  v-else
                  class="text-sm text-[var(--app-shell-muted)]"
                >
                  Belum diisi
                </p>
                <p
                  v-if="pair.right && errors.option[form.options.indexOf(pair.right)]"
                  class="mt-2 text-sm text-red-300"
                  role="alert"
                >
                  {{ pair.right ? errors.option[form.options.indexOf(pair.right)] : '' }}
                </p>
              </div>
            </div>
            <UButton
              type="button"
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
          <article
            v-for="(option, index) in form.options"
            :key="index"
            class="rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
          >
            <div class="flex items-start gap-3">
              <span class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--app-shell-bg)] text-sm font-semibold text-[var(--app-shell-text)]">
                {{ optionLabel(index) }}
              </span>
              <div class="min-w-0 flex-1">
                <div
                  v-if="toPlainText(option.text) || /<img\b/i.test(option.text)"
                  class="rich-text-rendered min-h-12 rounded-xl border border-[var(--app-shell-border)] bg-[var(--app-shell-bg)] p-3"
                  v-html="optionPreviewHtml[index]"
                />
                <p
                  v-else
                  class="rounded-xl border border-dashed border-[var(--app-shell-border)] px-3 py-4 text-sm text-[var(--app-shell-muted)]"
                >
                  Belum diisi
                </p>
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <div
                    v-if="form.type === 'TRUE_FALSE'"
                    class="flex rounded-lg border border-[var(--app-shell-border)] p-1"
                    role="group"
                    :aria-label="`Nilai pernyataan ${index + 1}`"
                  >
                    <UButton
                      type="button"
                      size="xs"
                      :color="option.isCorrect ? 'success' : 'neutral'"
                      :variant="option.isCorrect ? 'solid' : 'ghost'"
                      :aria-pressed="option.isCorrect"
                      @click="setTrueFalse(index, true)"
                    >
                      Benar
                    </UButton>
                    <UButton
                      type="button"
                      size="xs"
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
                    class="flex cursor-pointer items-center gap-2 text-sm text-[var(--app-shell-text)]"
                  >
                    <input
                      :name="form.type === 'SINGLE' ? 'correct-option' : `correct-option-${index}`"
                      :type="form.type === 'SINGLE' ? 'radio' : 'checkbox'"
                      :checked="option.isCorrect"
                      :aria-label="`Jawaban benar opsi ${optionLabel(index)}`"
                      @change="setCorrect(index, ($event.target as HTMLInputElement).checked)"
                    >
                    Jawaban benar
                  </label>
                </div>
                <p
                  v-if="errors.option[index]"
                  class="mt-2 text-sm text-red-300"
                  role="alert"
                >
                  {{ errors.option[index] }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <UButton
                  type="button"
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-pencil"
                  :aria-label="`Edit ${form.type === 'TRUE_FALSE' ? 'pernyataan' : 'opsi'} ${optionLabel(index)}`"
                  @click="openOptionEditor(index)"
                />
                <UButton
                  type="button"
                  icon="i-lucide-trash-2"
                  color="error"
                  variant="ghost"
                  :disabled="form.options.length <= 2"
                  :aria-label="`Hapus ${form.type === 'TRUE_FALSE' ? 'pernyataan' : 'opsi'} ${optionLabel(index)}`"
                  @click="removeOption(index)"
                />
              </div>
            </div>
          </article>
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
    </div>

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
        type="submit"
        :loading="submitting"
      >
        {{ submitLabel }}
      </UButton>
    </div>
  </form>

  <UModal
    v-model:open="isQuestionEditorOpen"
    title="Edit pertanyaan"
    :ui="{ overlay: 'z-[70]', content: 'z-[80] sm:max-w-3xl' }"
  >
    <template #body>
      <RichTextEditor
        v-model="questionDraft"
        placeholder="Tulis pertanyaan..."
      />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          @click="isQuestionEditorOpen = false"
        >
          Batal
        </UButton>
        <UButton
          type="button"
          @click="saveQuestionEditor"
        >
          Simpan
        </UButton>
      </div>
    </template>
  </UModal>

  <UModal
    v-model:open="isOptionEditorOpen"
    :title="editingOptionDialogTitle"
    :ui="{ overlay: 'z-[70]', content: 'z-[80] sm:max-w-3xl' }"
    @after:leave="editingOptionIndex = null"
  >
    <template #body>
      <RichTextEditor
        v-model="optionDraft"
        mode="option"
        editor-label="Teks opsi jawaban"
        placeholder="Tulis opsi jawaban..."
      />
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton
          type="button"
          color="neutral"
          variant="ghost"
          @click="cancelOptionEditor"
        >
          Batal
        </UButton>
        <UButton
          type="button"
          @click="saveOptionEditor"
        >
          Simpan
        </UButton>
      </div>
    </template>
  </UModal>
</template>
