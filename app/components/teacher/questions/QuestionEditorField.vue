<!-- The field preview is sanitized immediately before rendering rich text and math. -->
<!-- eslint-disable vue/no-v-html -->
<template>
  <div
    class="question-editor-field min-w-0"
    data-question-editor-field
    :data-active="active"
    :data-field-id="fieldId"
  >
    <div
      v-if="!active"
      ref="previewTrigger"
      class="question-editor-field__preview"
      role="button"
      tabindex="0"
      :aria-label="`Edit ${label}`"
      :aria-describedby="error || uploadError ? `${fieldId}-error` : undefined"
      @click="activate"
      @keydown.enter.prevent="activate"
      @keydown.space.prevent="activate"
    >
      <div
        v-if="hasContent"
        class="rich-text-rendered question-editor-field__preview-content"
        v-html="previewHtml"
      />
      <span
        v-else
        class="question-editor-field__placeholder"
      >
        {{ placeholder }}
      </span>
      <UIcon
        name="i-lucide-pencil"
        class="question-editor-field__edit-icon"
        aria-hidden="true"
      />
    </div>
    <div
      v-if="editorMounted"
      v-show="active"
      class="question-editor-field__editor"
      :class="{ 'question-editor-field__editor--active': active }"
      @keydown.esc.stop.prevent="deactivate"
    >
      <RichTextEditor
        ref="richTextEditor"
        :model-value="modelValue"
        :mode="mode"
        :editor-label="label"
        :placeholder="placeholder"
        :active="active"
        :disabled="disabled || (!active && !isUploading)"
        @ready="focusWhenReady"
        @update:model-value="emit('update:modelValue', $event)"
        @update:uploading="setUploading"
        @update:upload-error="setUploadError"
        @update:overlay="emit('overlay', fieldId, $event)"
      />
    </div>
    <p
      v-if="error || uploadError"
      :id="`${fieldId}-error`"
      class="question-editor-field__error"
      role="alert"
    >
      {{ error }}{{ error && uploadError ? ' ' : '' }}{{ uploadError }}
    </p>
  </div>
</template>
<!-- eslint-enable vue/no-v-html -->

<script setup lang="ts">
import 'katex/dist/katex.min.css'
import { computed, nextTick, ref, watch } from 'vue'

import { createSanitizer } from '#shared/question-validation'
import RichTextEditor from '../../editor/RichTextEditor.vue'
import { renderRichText } from '../../../utils/rich-text-renderer'
import { hasRenderableQuestionFieldContent } from './question-editor-field-utils'

type RichTextEditorInstance = {
  focus: (position?: 'start' | 'end') => boolean
}

const props = withDefaults(defineProps<{
  fieldId: string
  label: string
  modelValue: string
  mode?: 'body' | 'option'
  placeholder: string
  active: boolean
  disabled?: boolean
  error?: string
}>(), {
  mode: 'option',
  disabled: false,
  error: '',
})

const emit = defineEmits<{
  'activate': [fieldId: string]
  'deactivate': [fieldId: string]
  'update:modelValue': [value: string]
  'uploading': [fieldId: string, uploading: boolean]
  'upload-error': [fieldId: string, message: string]
  'overlay': [fieldId: string, open: boolean]
}>()

const previewTrigger = ref<HTMLElement | null>(null)
const richTextEditor = ref<RichTextEditorInstance | null>(null)
const isUploading = ref(false)
const uploadError = ref('')
let focusToken = 0

const config = useRuntimeConfig()
const sanitizer = createSanitizer({ mediaPublicUrlPrefix: config.public.mediaPublicUrlPrefix })
const sanitizedContent = computed(() => props.mode === 'body'
  ? sanitizer.body(props.modelValue)
  : sanitizer.option(props.modelValue))
const previewHtml = computed(() => renderRichText(sanitizedContent.value))
const hasContent = computed(() => hasRenderableQuestionFieldContent(sanitizedContent.value))
const editorMounted = computed(() => props.active || isUploading.value)

watch(() => props.active, (active) => {
  const token = ++focusToken
  if (!active) return
  uploadError.value = ''
  void focusWhenReady(token)
}, { immediate: true })

function activate() {
  if (props.disabled) return
  uploadError.value = ''
  emit('activate', props.fieldId)
}

async function deactivate() {
  if (!props.active) return
  emit('deactivate', props.fieldId)
  await nextTick()
  previewTrigger.value?.focus()
}

async function focusWhenReady(requestToken = focusToken) {
  await nextTick()
  if (!props.active || requestToken !== focusToken) return
  const focused = richTextEditor.value?.focus('end') ?? false
  if (focused) return
  await nextTick()
  if (props.active && requestToken === focusToken) richTextEditor.value?.focus('end')
}

function setUploading(uploading: boolean) {
  isUploading.value = uploading
  if (uploading) uploadError.value = ''
  emit('uploading', props.fieldId, uploading)
}

function setUploadError(message: string) {
  uploadError.value = message
  if (message) emit('upload-error', props.fieldId, message)
}
</script>
