<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

import QuestionEditorField from './QuestionEditorField.vue'
import { sanitizeEditorContent } from '../../editor/rich-text-editor-utils'
import {
  createEmptyQuestion,
  emptyFieldErrors,
  optionLabel,
  questionToForm,
  switchQuestionType,
  validateQuestionForm,
  type EditableQuestionType,
  type QuestionFieldErrors,
  type QuestionForm,
  type QuestionOptionInput,
  type QuestionSubmitIntent,
  type SavedQuestion,
} from './question-editor-utils'

type EditorQuestionOption = QuestionOptionInput & { editorId: string }
type EditorQuestionForm = Omit<QuestionForm, 'options'> & { options: EditorQuestionOption[] }

const QUESTION_BODY_EDITOR_ID = 'question-body'
let nextEditorId = 0

const props = withDefaults(defineProps<{
  initialQuestion?: SavedQuestion | null
  categories: Array<{ id: string, name: string }>
  defaultCategoryId?: string
  defaultType?: EditableQuestionType
  showCategory?: boolean
  submitting?: boolean
  serverError?: string
  submitLabel?: string
  allowSaveAndCreate?: boolean
}>(), {
  initialQuestion: null,
  defaultCategoryId: '',
  defaultType: 'SINGLE',
  showCategory: true,
  submitting: false,
  serverError: '',
  submitLabel: 'Simpan soal',
  allowSaveAndCreate: false,
})

const emit = defineEmits<{
  submit: [value: QuestionForm, intent: QuestionSubmitIntent]
  cancel: []
}>()

const editorRoot = ref<HTMLElement | null>(null)
const activeFieldId = ref<string | null>(null)
const overlayFieldId = ref<string | null>(null)
const pendingUploadIds = ref(new Set<string>())
const uploadPendingMessage = ref('')
const errors = ref<QuestionFieldErrors>(emptyFieldErrors())
const form = reactive<EditorQuestionForm>(createEditorForm(props.defaultType, props.defaultCategoryId))

const hasPendingUploads = computed(() => pendingUploadIds.value.size > 0)
const questionTypeItems = [
  { label: 'Pilihan ganda', value: 'SINGLE', description: 'Satu jawaban benar' },
  { label: 'Multijawaban', value: 'MULTIPLE', description: 'Beberapa jawaban benar' },
  { label: 'Benar / Salah', value: 'TRUE_FALSE', description: 'Nilai setiap pernyataan' },
  { label: 'Menjodohkan', value: 'MATCHING', description: 'Pasangkan item kiri dan kanan' },
]

function createEditorForm(type: EditableQuestionType, categoryId: string): EditorQuestionForm {
  return addEditorIds(createEmptyQuestion(type, categoryId))
}

function addEditorId(option: QuestionOptionInput): EditorQuestionOption {
  return {
    ...option,
    editorId: `question-option-${++nextEditorId}`,
  }
}

function addEditorIds(value: QuestionForm): EditorQuestionForm {
  return {
    categoryId: value.categoryId,
    type: value.type,
    body: value.body,
    explanation: value.explanation,
    options: value.options.map(addEditorId),
  }
}

function toQuestionOption(option: EditorQuestionOption): QuestionOptionInput {
  const result: QuestionOptionInput = {
    text: option.text,
    isCorrect: option.isCorrect,
  }
  if (option.side) result.side = option.side
  if (option.matchKey) result.matchKey = option.matchKey
  return result
}

function toQuestionForm(value: EditorQuestionForm): QuestionForm {
  return {
    categoryId: value.categoryId,
    type: value.type,
    body: value.body,
    explanation: value.explanation,
    options: value.options.map(toQuestionOption),
  }
}

function setForm(value: QuestionForm) {
  const sanitizedValue: QuestionForm = {
    ...value,
    body: sanitizeEditorContent(value.body, 'body'),
    options: value.options.map(option => ({
      ...option,
      text: sanitizeEditorContent(option.text, 'option'),
    })),
  }
  form.categoryId = sanitizedValue.categoryId
  form.type = sanitizedValue.type
  form.body = sanitizedValue.body
  form.explanation = sanitizedValue.explanation
  form.options = addEditorIds(sanitizedValue).options
  activeFieldId.value = null
  overlayFieldId.value = null
  pendingUploadIds.value = new Set()
  uploadPendingMessage.value = ''
  errors.value = emptyFieldErrors()
}

watch(() => props.initialQuestion, (question) => {
  const questionForm = question ? questionToForm(question) : null
  setForm(questionForm ?? createEmptyQuestion(props.defaultType, props.defaultCategoryId))
}, { immediate: true })

function updateType(value: unknown) {
  if (typeof value !== 'string') return
  if (value !== 'SINGLE' && value !== 'MULTIPLE' && value !== 'MATCHING' && value !== 'TRUE_FALSE') return
  setForm(switchQuestionType(toQuestionForm(form), value as EditableQuestionType))
}

async function addOption() {
  clearOptionErrors()
  if (form.type === 'MATCHING') {
    await addMatchingPair()
    return
  }
  if (form.type === 'TRUE_FALSE' && form.options.length >= 8) return
  const option = addEditorId({ text: '', isCorrect: form.type === 'SINGLE' && form.options.length === 0 })
  form.options.push(option)
  await activateField(option.editorId)
}

async function addMatchingPair() {
  const usedKeys = new Set(form.options.map(option => option.matchKey).filter((key): key is string => Boolean(key)))
  let nextKey = form.options.length / 2 + 1
  while (usedKeys.has(String(nextKey))) nextKey += 1
  const matchKey = String(nextKey)
  const pair = [
    addEditorId({ text: '', isCorrect: false, side: 'LEFT', matchKey }),
    addEditorId({ text: '', isCorrect: false, side: 'RIGHT', matchKey }),
  ]
  form.options.push(...pair)
  const left = pair[0]
  if (left) await activateField(left.editorId)
}

function removeOption(index: number) {
  if (form.options.length <= 2) return
  const removed = form.options[index]
  if (removed?.editorId === activeFieldId.value) activeFieldId.value = null
  form.options.splice(index, 1)
  if (form.type === 'SINGLE' && removed?.isCorrect && !form.options.some(option => option.isCorrect) && form.options[0]) {
    form.options[0].isCorrect = true
  }
  clearOptionErrors()
}

function removeMatchingPair(matchKey: string | undefined) {
  if (!matchKey || form.options.filter(option => option.side === 'LEFT').length <= 2) return
  const removed = form.options.filter(option => option.matchKey === matchKey)
  if (removed.some(option => option.editorId === activeFieldId.value)) activeFieldId.value = null
  const indexes = form.options
    .map((option, index) => option.matchKey === matchKey ? index : -1)
    .filter(index => index >= 0)
    .sort((first, second) => second - first)
  for (const index of indexes) form.options.splice(index, 1)
  clearOptionErrors()
}

const matchingPairs = computed(() => form.options
  .filter(option => option.side === 'LEFT')
  .map((left, index) => {
    const right = form.options.find(option => option.side === 'RIGHT' && option.matchKey === left.matchKey)
    return {
      left,
      right,
      index,
      leftIndex: form.options.findIndex(option => option.editorId === left.editorId),
      rightIndex: right ? form.options.findIndex(option => option.editorId === right.editorId) : -1,
    }
  }))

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

function updateBody(value: string) {
  form.body = value
  errors.value.body = undefined
}

function updateOptionText(option: EditorQuestionOption, value: string) {
  option.text = value
  const index = form.options.findIndex(candidate => candidate.editorId === option.editorId)
  if (index >= 0) clearOptionError(index)
  errors.value.options = undefined
}

function clearOptionError(index: number) {
  errors.value.option = Object.entries(errors.value.option).reduce<Record<number, string>>((result, [key, message]) => {
    if (Number(key) !== index) result[Number(key)] = message
    return result
  }, {})
}

function clearOptionErrors() {
  errors.value.options = undefined
  errors.value.option = {}
}

function hasField(fieldId: string) {
  return fieldId === QUESTION_BODY_EDITOR_ID || form.options.some(option => option.editorId === fieldId)
}

async function activateField(fieldId: string) {
  if (props.submitting || !hasField(fieldId)) return
  activeFieldId.value = fieldId
  await nextTick()
}

function deactivateField(fieldId: string) {
  if (activeFieldId.value === fieldId) activeFieldId.value = null
}

function setFieldUploading(fieldId: string, uploading: boolean) {
  const next = new Set(pendingUploadIds.value)
  if (uploading) {
    next.add(fieldId)
    uploadPendingMessage.value = 'Tunggu unggahan gambar selesai sebelum menyimpan.'
  }
  else {
    next.delete(fieldId)
    if (next.size === 0) uploadPendingMessage.value = ''
  }
  pendingUploadIds.value = next
}

function setFieldOverlay(fieldId: string, open: boolean) {
  if (open) overlayFieldId.value = fieldId
  else if (overlayFieldId.value === fieldId) overlayFieldId.value = null
}

function activeFieldElement() {
  return editorRoot.value?.querySelector<HTMLElement>('[data-question-editor-field][data-active="true"]') ?? null
}

function isEditorControl(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest('[data-question-editor-control]'))
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (!activeFieldId.value || overlayFieldId.value) return
  const target = event.target
  if (!(target instanceof Node)) return
  if (activeFieldElement()?.contains(target) || isEditorControl(target)) return
  if (target instanceof Element && target.closest('[data-question-editor-field]')) return
  activeFieldId.value = null
}

function handleDocumentFocusIn(event: FocusEvent) {
  if (!activeFieldId.value || overlayFieldId.value) return
  const target = event.target
  if (!(target instanceof Node)) return
  const field = activeFieldElement()
  // The drawer may temporarily reclaim focus while the preview is replaced by the editor.
  if (field?.contains(target) || (field && target.contains(field))) return
  if (target instanceof Element && target.closest('[data-question-editor-field]')) return
  activeFieldId.value = null
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown, true)
  document.addEventListener('focusin', handleDocumentFocusIn)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true)
  document.removeEventListener('focusin', handleDocumentFocusIn)
})

async function focusFirstInvalid() {
  if (errors.value.categoryId && props.showCategory) {
    document.getElementById('question-category')?.focus()
    return
  }
  if (errors.value.type) {
    document.getElementById('question-type')?.focus()
    return
  }
  if (errors.value.body) {
    await activateField(QUESTION_BODY_EDITOR_ID)
    return
  }
  const optionIndexes = Object.keys(errors.value.option)
    .map(Number)
    .filter(Number.isInteger)
    .sort((first, second) => first - second)
  const firstInvalidIndex = optionIndexes[0]
  if (firstInvalidIndex !== undefined && form.options[firstInvalidIndex]) {
    await activateField(form.options[firstInvalidIndex].editorId)
    return
  }
  if (errors.value.options && form.options[0]) await activateField(form.options[0].editorId)
}

async function submit(intent: QuestionSubmitIntent = 'save') {
  if (props.submitting) return
  if (hasPendingUploads.value) {
    uploadPendingMessage.value = 'Tunggu unggahan gambar selesai sebelum menyimpan.'
    return
  }
  errors.value = emptyFieldErrors()
  const result = validateQuestionForm(toQuestionForm(form))
  if (!result.success) {
    errors.value = result.errors
    await focusFirstInvalid()
    return
  }
  emit('submit', result.data, intent)
}
</script>

<template>
  <form
    ref="editorRoot"
    class="app-shell question-editor-form space-y-6"
    novalidate
    @submit.prevent="submit('save')"
  >
    <UAlert
      v-if="serverError"
      color="error"
      variant="soft"
      :description="serverError"
      role="alert"
    />
    <UAlert
      v-if="uploadPendingMessage"
      color="warning"
      variant="soft"
      :description="uploadPendingMessage"
      role="status"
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
          :disabled="submitting || hasPendingUploads"
          :ui="{ fieldset: 'grid grid-cols-2 gap-2 sm:grid-cols-4', item: 'w-full' }"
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
          :disabled="submitting"
          class="w-full"
        />
      </UFormField>
    </div>

    <section
      aria-labelledby="question-block-heading"
      class="space-y-3"
    >
      <div class="flex items-center justify-between gap-3">
        <div>
          <h2
            id="question-block-heading"
            class="text-base font-semibold text-[var(--app-shell-text)]"
          >
            Pertanyaan
          </h2>
          <p class="mt-1 text-sm text-[var(--app-shell-muted)]">
            Klik area pertanyaan untuk mulai mengetik.
          </p>
        </div>
        <span class="text-xs font-medium text-primary">Wajib</span>
      </div>
      <QuestionEditorField
        :field-id="QUESTION_BODY_EDITOR_ID"
        label="isi pertanyaan"
        :model-value="form.body"
        mode="body"
        placeholder="Klik untuk menulis pertanyaan..."
        :active="activeFieldId === QUESTION_BODY_EDITOR_ID"
        :disabled="submitting"
        :error="errors.body"
        @activate="activateField"
        @deactivate="deactivateField"
        @update:model-value="updateBody"
        @uploading="setFieldUploading"
        @overlay="setFieldOverlay"
      />
    </section>

    <section
      aria-labelledby="answers-heading"
      class="space-y-3"
    >
      <div class="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2
            id="answers-heading"
            class="text-base font-semibold text-[var(--app-shell-text)]"
          >
            {{ form.type === 'TRUE_FALSE' ? 'Pernyataan' : form.type === 'MATCHING' ? 'Pasangan' : 'Pilihan jawaban' }}
          </h2>
          <p class="mt-1 text-sm text-[var(--app-shell-muted)]">
            {{ form.type === 'TRUE_FALSE' ? 'Klik pernyataan untuk mengetik, lalu pilih Benar atau Salah.' : form.type === 'MATCHING' ? 'Isi item kiri dan pasangan kanannya.' : form.type === 'SINGLE' ? 'Klik opsi untuk mengetik, lalu pilih satu kunci jawaban.' : 'Klik opsi untuk mengetik, lalu pilih semua kunci jawaban yang benar.' }}
          </p>
        </div>
        <p
          v-if="form.type === 'SINGLE'"
          class="text-sm font-medium text-primary"
        >
          Pilih satu kunci jawaban
        </p>
        <p
          v-else-if="form.type === 'MULTIPLE'"
          class="text-sm font-medium text-primary"
        >
          Pilih semua kunci jawaban
        </p>
        <p
          v-else-if="form.type === 'TRUE_FALSE' || form.type === 'MATCHING'"
          class="text-sm font-medium text-primary"
          aria-live="polite"
        >
          Skor maksimal: 1
        </p>
      </div>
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
        <article
          v-for="pair in matchingPairs"
          :key="pair.left.editorId"
          class="question-editor-answer-row rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
        >
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="min-w-0 space-y-2">
              <span class="block text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
                Kiri {{ pair.index + 1 }}
              </span>
              <QuestionEditorField
                :field-id="pair.left.editorId"
                :label="`item kiri ${pair.index + 1}`"
                :model-value="pair.left.text"
                mode="option"
                placeholder="Klik untuk menulis item kiri..."
                :active="activeFieldId === pair.left.editorId"
                :disabled="submitting"
                :error="errors.option[pair.leftIndex]"
                @activate="activateField"
                @deactivate="deactivateField"
                @update:model-value="updateOptionText(pair.left, $event)"
                @uploading="setFieldUploading"
                @overlay="setFieldOverlay"
              />
            </div>
            <div
              v-if="pair.right"
              class="min-w-0 space-y-2"
            >
              <span class="block text-xs font-medium uppercase tracking-wide text-[var(--app-shell-muted)]">
                Kanan {{ pair.index + 1 }}
              </span>
              <QuestionEditorField
                :field-id="pair.right.editorId"
                :label="`pasangan kanan ${pair.index + 1}`"
                :model-value="pair.right.text"
                mode="option"
                placeholder="Klik untuk menulis pasangan kanan..."
                :active="activeFieldId === pair.right.editorId"
                :disabled="submitting"
                :error="errors.option[pair.rightIndex]"
                @activate="activateField"
                @deactivate="deactivateField"
                @update:model-value="updateOptionText(pair.right, $event)"
                @uploading="setFieldUploading"
                @overlay="setFieldOverlay"
              />
            </div>
          </div>
          <UButton
            type="button"
            class="mt-3"
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            data-question-editor-control
            :disabled="submitting || hasPendingUploads || matchingPairs.length <= 2"
            :aria-label="`Hapus pasangan ${pair.index + 1}`"
            @click="removeMatchingPair(pair.left.matchKey)"
          >
            Hapus pasangan
          </UButton>
        </article>
      </div>

      <div
        v-else
        class="space-y-3"
      >
        <article
          v-for="(option, index) in form.options"
          :key="option.editorId"
          class="question-editor-answer-row rounded-2xl border border-[var(--app-shell-border)] bg-[var(--app-shell-surface)] p-3"
        >
          <div class="flex min-w-0 items-start gap-3">
            <span class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--app-shell-bg)] text-sm font-semibold text-[var(--app-shell-text)]">
              {{ form.type === 'TRUE_FALSE' ? index + 1 : optionLabel(index) }}
            </span>
            <div class="min-w-0 flex-1 space-y-3">
              <QuestionEditorField
                :field-id="option.editorId"
                :label="`${form.type === 'TRUE_FALSE' ? 'pernyataan' : 'opsi jawaban'} ${form.type === 'TRUE_FALSE' ? index + 1 : optionLabel(index)}`"
                :model-value="option.text"
                mode="option"
                :placeholder="form.type === 'TRUE_FALSE' ? 'Klik untuk menulis pernyataan...' : 'Klik untuk menulis opsi jawaban...'"
                :active="activeFieldId === option.editorId"
                :disabled="submitting"
                :error="errors.option[index]"
                @activate="activateField"
                @deactivate="deactivateField"
                @update:model-value="updateOptionText(option, $event)"
                @uploading="setFieldUploading"
                @overlay="setFieldOverlay"
              />
              <div class="flex flex-wrap items-center gap-2">
                <div
                  v-if="form.type === 'TRUE_FALSE'"
                  class="flex rounded-lg border border-[var(--app-shell-border)] p-1"
                  role="group"
                  :aria-label="`Nilai pernyataan ${index + 1}`"
                  data-question-editor-control
                >
                  <UButton
                    type="button"
                    size="xs"
                    :color="option.isCorrect ? 'success' : 'neutral'"
                    :variant="option.isCorrect ? 'solid' : 'ghost'"
                    :aria-pressed="option.isCorrect"
                    :disabled="submitting"
                    data-question-editor-control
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
                    :disabled="submitting"
                    data-question-editor-control
                    @click="setTrueFalse(index, false)"
                  >
                    Salah
                  </UButton>
                </div>
                <label
                  v-else
                  class="question-editor-key-control"
                  :class="{ 'question-editor-key-control--selected': option.isCorrect }"
                  data-question-editor-control
                >
                  <input
                    :name="form.type === 'SINGLE' ? 'correct-option' : `correct-option-${index}`"
                    :type="form.type === 'SINGLE' ? 'radio' : 'checkbox'"
                    :checked="option.isCorrect"
                    :disabled="submitting"
                    :aria-label="`${option.isCorrect ? 'Kunci jawaban' : 'Tandai sebagai kunci jawaban'} opsi ${optionLabel(index)}`"
                    @change="setCorrect(index, ($event.target as HTMLInputElement).checked)"
                  >
                  <UIcon
                    :name="option.isCorrect ? 'i-lucide-check-circle-2' : 'i-lucide-circle'"
                    aria-hidden="true"
                  />
                  {{ option.isCorrect ? 'Kunci jawaban' : 'Tandai sebagai kunci' }}
                </label>
              </div>
            </div>
            <UButton
              type="button"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              data-question-editor-control
              :disabled="submitting || hasPendingUploads || form.options.length <= 2"
              :aria-label="`Hapus ${form.type === 'TRUE_FALSE' ? 'pernyataan' : 'opsi'} ${form.type === 'TRUE_FALSE' ? index + 1 : optionLabel(index)}`"
              @click="removeOption(index)"
            />
          </div>
        </article>
      </div>

      <UButton
        type="button"
        icon="i-lucide-plus"
        color="neutral"
        variant="soft"
        data-question-editor-control
        :disabled="submitting || hasPendingUploads || (form.type === 'TRUE_FALSE' && form.options.length >= 8)"
        @click="addOption"
      >
        {{ form.type === 'TRUE_FALSE' ? 'Tambah pernyataan' : form.type === 'MATCHING' ? 'Tambah pasangan' : 'Tambah opsi' }}
      </UButton>
    </section>

    <div class="flex flex-col-reverse justify-end gap-3 border-t border-[var(--app-shell-border)] pt-4 sm:flex-row sm:items-center">
      <UButton
        type="button"
        color="neutral"
        variant="ghost"
        :disabled="submitting"
        data-question-editor-control
        @click="emit('cancel')"
      >
        Batal
      </UButton>
      <div class="flex flex-col-reverse gap-2 sm:flex-row">
        <UButton
          v-if="allowSaveAndCreate"
          type="button"
          color="neutral"
          variant="soft"
          icon="i-lucide-copy-plus"
          data-question-editor-control
          :disabled="submitting || hasPendingUploads"
          @click="submit('saveAndCreate')"
        >
          Simpan & buat lagi
        </UButton>
        <UButton
          type="submit"
          data-question-editor-control
          :loading="submitting"
          :disabled="hasPendingUploads"
        >
          {{ submitLabel }}
        </UButton>
      </div>
    </div>
  </form>
</template>
