<template>
  <div
    class="rich-text-editor rich-text-editor--compact"
    :class="{ 'rich-text-editor--disabled': disabled }"
  >
    <div
      v-if="!editor"
      class="rich-text-editor__loading"
      role="status"
      aria-live="polite"
    >
      Memuat editor...
    </div>
    <template v-else>
      <div
        class="rich-text-editor__toolbar"
        role="toolbar"
        aria-label="Alat pemformatan opsi"
        @mousedown.prevent
      >
        <button
          type="button"
          class="rich-text-editor__button"
          title="Sisipkan rumus"
          aria-label="Sisipkan rumus"
          :disabled="disabled"
          @click="isMathDialogOpen = true"
        >
          <span aria-hidden="true">∑</span>
        </button>
        <button
          type="button"
          class="rich-text-editor__button"
          title="Sisipkan gambar"
          aria-label="Sisipkan gambar"
          :disabled="disabled || isUploading"
          @click="imageInput?.click()"
        >
          <span aria-hidden="true">▧</span>
        </button>
        <input
          ref="imageInput"
          class="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          @change="selectImage"
        >
        <button
          v-for="tool in tools"
          :key="tool.name"
          type="button"
          class="rich-text-editor__button"
          :class="{ 'is-active': tool.isActive() }"
          :title="tool.label"
          :aria-label="tool.label"
          :aria-pressed="tool.isActive()"
          :disabled="disabled"
          @click="tool.run()"
        >
          <span aria-hidden="true">{{ tool.symbol }}</span>
        </button>
      </div>
      <p
        v-if="isUploading"
        class="rich-text-editor__status"
        role="status"
      >
        Mengunggah gambar... {{ uploadState.progress }}%
      </p>
      <p
        v-if="uploadState.error"
        class="rich-text-editor__error"
        role="alert"
      >
        {{ uploadState.error }}
      </p>
      <EditorContent
        :editor="editor"
        class="rich-text-editor__content"
        :data-placeholder="placeholder"
      />
    </template>
    <MathFormulaDialog
      v-model:open="isMathDialogOpen"
      @insert="insertMath"
    />
  </div>
</template>

<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3'
import Underline from '@tiptap/extension-underline'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import Document from '@tiptap/extension-document'
import Text from '@tiptap/extension-text'
import Paragraph from '@tiptap/extension-paragraph'
import Bold from '@tiptap/extension-bold'
import Italic from '@tiptap/extension-italic'
import { computed, ref, watch } from 'vue'

import { UploadedImage } from './image-extension'
import { MathFormula } from './math-extension'
import MathFormulaDialog from './MathFormulaDialog.vue'
import { uploadImage, type ImageUploadState } from './image-upload'
import { sanitizeEditorContent, sanitizePastedContent } from './rich-text-editor-utils'

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  disabled?: boolean
}>(), {
  modelValue: '',
  placeholder: 'Tulis opsi jawaban...',
  disabled: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
const imageInput = ref<HTMLInputElement | null>(null)
const uploadState = ref<ImageUploadState>({ progress: 0, error: '' })
const isUploading = ref(false)
const isMathDialogOpen = ref(false)

async function insertImage(file: File) {
  isUploading.value = true
  try {
    const uploaded = await uploadImage(file, uploadState.value)
    let alt = ''
    try {
      alt = window.prompt('Teks alternatif (opsional)', '')?.trim() ?? ''
    }
    catch {
      // Some browsers block page prompts; an empty alt text is still valid for an optional description.
    }
    editor.value?.chain().focus().insertContent({ type: 'uploadedImage', attrs: { src: uploaded.url, alt } }).run()
  }
  catch {
    // The upload helper provides the Indonesian error message.
  }
  finally {
    isUploading.value = false
    if (imageInput.value) imageInput.value.value = ''
  }
}

function insertMath(latex: string) {
  editor.value?.chain().focus().insertContent({ type: 'math', attrs: { latex } }).run()
}

function selectImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) void insertImage(file)
}

const editor = useEditor({

  content: sanitizeEditorContent(props.modelValue, 'option'),
  editable: !props.disabled,
  extensions: [Document, Paragraph, Text, Bold, Italic, Underline, Subscript, Superscript, UploadedImage, MathFormula],
  editorProps: {
    attributes: {
      'class': 'rich-text-editor__prose rich-text-editor__prose--compact',
      'role': 'textbox',
      'aria-multiline': 'false',
      'aria-label': 'Teks opsi jawaban',
      'data-placeholder': props.placeholder,
    },
    transformPastedHTML: html => sanitizePastedContent(html, 'option'),
    handlePaste: (_view, event) => {
      const file = [...(event.clipboardData?.files ?? [])].find(candidate => candidate.type.startsWith('image/'))
      if (!file) return false
      event.preventDefault()
      void insertImage(file)
      return true
    },
    handleDrop: (_view, event) => {
      const file = [...(event.dataTransfer?.files ?? [])].find(candidate => candidate.type.startsWith('image/'))
      if (!file) return false
      event.preventDefault()
      void insertImage(file)
      return true
    },
  },
  onUpdate: ({ editor: currentEditor }) => {
    emit('update:modelValue', sanitizeEditorContent(currentEditor.getHTML(), 'option'))
  },
})

watch(() => props.modelValue, (value) => {
  const currentEditor = editor.value
  if (!currentEditor) return

  const content = sanitizeEditorContent(value, 'option')
  const currentContent = sanitizeEditorContent(currentEditor.getHTML(), 'option')
  if (content !== currentContent) currentEditor.commands.setContent(content, { emitUpdate: false })
})

const tools = computed(() => editor.value
  ? [
      { name: 'bold', label: 'Tebal', symbol: 'B', isActive: () => editor.value?.isActive('bold') ?? false, run: () => editor.value?.chain().focus().toggleBold().run() },
      { name: 'italic', label: 'Miring', symbol: 'I', isActive: () => editor.value?.isActive('italic') ?? false, run: () => editor.value?.chain().focus().toggleItalic().run() },
      { name: 'underline', label: 'Garis bawah', symbol: 'U', isActive: () => editor.value?.isActive('underline') ?? false, run: () => editor.value?.chain().focus().toggleUnderline().run() },
      { name: 'subscript', label: 'Subskrip', symbol: 'X₂', isActive: () => editor.value?.isActive('subscript') ?? false, run: () => editor.value?.chain().focus().toggleSubscript().run() },
      { name: 'superscript', label: 'Superskrip', symbol: 'X²', isActive: () => editor.value?.isActive('superscript') ?? false, run: () => editor.value?.chain().focus().toggleSuperscript().run() },
    ]
  : [])
</script>
