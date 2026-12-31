<template>
  <div
    class="rich-text-editor"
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
        aria-label="Alat pemformatan teks"
        @mousedown.prevent
      >
        <button
          v-if="compactToolbar"
          type="button"
          class="rich-text-editor__button"
          :aria-expanded="isToolbarExpanded"
          :aria-label="isToolbarExpanded ? 'Sembunyikan alat pemformatan' : 'Tampilkan alat pemformatan'"
          :title="isToolbarExpanded ? 'Sembunyikan alat pemformatan' : 'Tampilkan alat pemformatan'"
          :disabled="disabled"
          @click="isToolbarExpanded = !isToolbarExpanded"
        >
          <span aria-hidden="true">Aa</span>
        </button>
        <template v-if="!compactToolbar || isToolbarExpanded">
          <button
            v-for="tool in inlineTools"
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
          <span
            class="rich-text-editor__separator"
            aria-hidden="true"
          />
          <button
            v-if="mode === 'body'"
            type="button"
            class="rich-text-editor__button"
            :class="{ 'is-active': editor.isActive('bulletList') }"
            title="Daftar berpoin"
            aria-label="Daftar berpoin"
            :aria-pressed="editor.isActive('bulletList')"
            :disabled="disabled"
            @click="editor.chain().focus().toggleBulletList().run()"
          >
            •
          </button>
          <button
            type="button"
            class="rich-text-editor__button"
            title="Sisipkan rumus"
            aria-label="Sisipkan rumus"
            :disabled="disabled"
            @click="openMathDialog"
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
            v-if="mode === 'body'"
            type="button"
            class="rich-text-editor__button"
            :class="{ 'is-active': editor.isActive('orderedList') }"
            title="Daftar bernomor"
            aria-label="Daftar bernomor"
            :aria-pressed="editor.isActive('orderedList')"
            :disabled="disabled"
            @click="editor.chain().focus().toggleOrderedList().run()"
          >
            1.
          </button>
          <button
            type="button"
            class="rich-text-editor__button"
            title="Sisipkan tabel"
            aria-label="Sisipkan tabel"
            :disabled="disabled"
            @click="editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()"
          >
            ▦
          </button>
          <template v-if="editor.isActive('table')">
            <span
              class="rich-text-editor__separator"
              aria-hidden="true"
            />
            <button
              type="button"
              class="rich-text-editor__button"
              title="Tambah baris"
              aria-label="Tambah baris"
              :disabled="disabled"
              @click="editor.chain().focus().addRowAfter().run()"
            >
              <span aria-hidden="true">＋↕</span>
            </button>
            <button
              type="button"
              class="rich-text-editor__button"
              title="Hapus baris"
              aria-label="Hapus baris"
              :disabled="disabled"
              @click="editor.chain().focus().deleteRow().run()"
            >
              <span aria-hidden="true">－↕</span>
            </button>
            <button
              type="button"
              class="rich-text-editor__button"
              title="Tambah kolom"
              aria-label="Tambah kolom"
              :disabled="disabled"
              @click="editor.chain().focus().addColumnAfter().run()"
            >
              <span aria-hidden="true">＋↔</span>
            </button>
            <button
              type="button"
              class="rich-text-editor__button"
              title="Hapus kolom"
              aria-label="Hapus kolom"
              :disabled="disabled"
              @click="editor.chain().focus().deleteColumn().run()"
            >
              <span aria-hidden="true">－↔</span>
            </button>
            <button
              type="button"
              class="rich-text-editor__button"
              title="Hapus tabel"
              aria-label="Hapus tabel"
              :disabled="disabled"
              @click="editor.chain().focus().deleteTable().run()"
            >
              <span aria-hidden="true">⌫</span>
            </button>
          </template>
        </template>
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
      :initial-latex="mathDialogInitialLatex"
      @insert="insertMath"
    />
  </div>
</template>

<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3'
import Document from '@tiptap/extension-document'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import Bold from '@tiptap/extension-bold'
import Italic from '@tiptap/extension-italic'
import Underline from '@tiptap/extension-underline'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import BulletList from '@tiptap/extension-bullet-list'
import OrderedList from '@tiptap/extension-ordered-list'
import ListItem from '@tiptap/extension-list-item'
import { TableKit } from '@tiptap/extension-table'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

import { UploadedImage } from './image-extension'
import { MathFormula } from './math-extension'
import MathFormulaDialog from './MathFormulaDialog.vue'
import { uploadImage, type ImageUploadState } from './image-upload'
import { editorContentNeedsSync, sanitizeEditorContent, sanitizePastedContent } from './rich-text-editor-utils'

const props = withDefaults(defineProps<{
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  mode?: 'body' | 'option'
  editorLabel?: string
  autofocus?: boolean
  compactToolbar?: boolean
  active?: boolean
}>(), {
  modelValue: '',
  placeholder: 'Tulis pertanyaan...',
  disabled: false,
  mode: 'body',
  editorLabel: 'Isi pertanyaan',
  autofocus: false,
  compactToolbar: false,
  active: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:uploading': [value: boolean]
  'update:upload-error': [value: string]
  'update:overlay': [value: boolean]
  'ready': []
}>()
const imageInput = ref<HTMLInputElement | null>(null)
const uploadState = ref<ImageUploadState>({ progress: 0, error: '' })
const imageInsertionRange = ref<{ from: number, to: number } | null>(null)
const isDestroyed = ref(false)
const isUploading = ref(false)
const isToolbarExpanded = ref(false)
const isMathDialogOpen = ref(false)
const mathDialogInitialLatex = ref('')
const mathSelectionRange = ref<{ from: number, to: number } | null>(null)

async function insertImage(file: File) {
  const currentEditor = editor.value
  if (!currentEditor || isUploading.value) return

  imageInsertionRange.value = {
    from: currentEditor.state.selection.from,
    to: currentEditor.state.selection.to,
  }
  uploadState.value.error = ''
  emit('update:upload-error', '')
  isUploading.value = true
  emit('update:uploading', true)
  try {
    const uploaded = await uploadImage(file, uploadState.value)
    let alt = ''
    try {
      alt = window.prompt('Teks alternatif (opsional)', '')?.trim() ?? ''
    }
    catch {
      // Some browsers block page prompts; an empty alt text is still valid for an optional description.
    }
    if (isDestroyed.value) return
    const content = { type: 'uploadedImage', attrs: { src: uploaded.url, alt } }
    const range = imageInsertionRange.value
    if (range) {
      currentEditor.commands.insertContentAt(range, content, { updateSelection: props.active })
      if (props.active && !props.disabled) currentEditor.commands.focus()
    }
    else if (!props.disabled) {
      currentEditor.chain().focus().insertContent(content).run()
    }
  }
  catch {
    emit('update:upload-error', uploadState.value.error || 'Gambar gagal diunggah. Coba lagi.')
  }
  finally {
    isUploading.value = false
    imageInsertionRange.value = null
    emit('update:uploading', false)
    if (imageInput.value) imageInput.value.value = ''
  }
}

function selectedMath() {
  const selection = editor.value?.state.selection as {
    from: number
    to: number
    node?: { type?: { name?: string }, attrs?: { latex?: unknown } }
  } | undefined
  if (selection?.node?.type?.name !== 'math') return null
  return {
    from: selection.from,
    to: selection.to,
    latex: typeof selection.node.attrs?.latex === 'string' ? selection.node.attrs.latex : '',
  }
}

function openMathDialog() {
  const selected = selectedMath()
  mathSelectionRange.value = selected ? { from: selected.from, to: selected.to } : null
  mathDialogInitialLatex.value = selected?.latex ?? ''
  isMathDialogOpen.value = true
}

function insertMath(latex: string) {
  const currentEditor = editor.value
  if (!currentEditor) return
  const range = mathSelectionRange.value
  if (range) {
    currentEditor.chain().focus().deleteRange(range).insertContent({ type: 'math', attrs: { latex } }).run()
  }
  else {
    currentEditor.chain().focus().insertContent({ type: 'math', attrs: { latex } }).run()
  }
  mathSelectionRange.value = null
}

function selectImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (file) void insertImage(file)
}

onBeforeUnmount(() => {
  isDestroyed.value = true
})

const editor = useEditor({
  autofocus: props.autofocus ? 'start' : false,
  content: sanitizeEditorContent(props.modelValue, props.mode),
  editable: !props.disabled,
  extensions: [
    Document,
    Paragraph,
    Text,
    Bold,
    Italic,
    Underline,
    Subscript,
    Superscript,
    BulletList,
    OrderedList,
    ListItem,
    TableKit.configure({ table: { resizable: false } }),
    UploadedImage,
    MathFormula,
  ],
  editorProps: {
    attributes: {
      'class': 'rich-text-editor__prose',
      'role': 'textbox',
      'aria-multiline': 'true',
      'aria-label': props.editorLabel,
      'data-placeholder': props.placeholder,
    },
    transformPastedHTML: html => sanitizePastedContent(html, props.mode),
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
  onCreate: () => {
    emit('ready')
  },
  onUpdate: ({ editor: currentEditor }) => {
    emit('update:modelValue', sanitizeEditorContent(currentEditor.getHTML(), props.mode))
  },
})

function focus(position: 'start' | 'end' = 'end') {
  return editor.value?.commands.focus(position) ?? false
}

defineExpose({ focus })

watch(isMathDialogOpen, (open) => {
  emit('update:overlay', open)
}, { flush: 'sync' })

watch(() => props.modelValue, (value) => {
  const currentEditor = editor.value
  if (!currentEditor) return

  if (editorContentNeedsSync(currentEditor.getHTML(), value, props.mode)) {
    currentEditor.commands.setContent(sanitizeEditorContent(value, props.mode), { emitUpdate: false })
  }
})

watch(() => props.disabled, (disabled) => {
  editor.value?.setEditable(!disabled)
  if (!disabled && props.autofocus) void nextTick(() => editor.value?.commands.focus('start'))
})

const inlineTools = computed(() => editor.value
  ? [
      { name: 'bold', label: 'Tebal', symbol: 'B', isActive: () => editor.value?.isActive('bold') ?? false, run: () => editor.value?.chain().focus().toggleBold().run() },
      { name: 'italic', label: 'Miring', symbol: 'I', isActive: () => editor.value?.isActive('italic') ?? false, run: () => editor.value?.chain().focus().toggleItalic().run() },
      { name: 'underline', label: 'Garis bawah', symbol: 'U', isActive: () => editor.value?.isActive('underline') ?? false, run: () => editor.value?.chain().focus().toggleUnderline().run() },
      { name: 'subscript', label: 'Subskrip', symbol: 'X₂', isActive: () => editor.value?.isActive('subscript') ?? false, run: () => editor.value?.chain().focus().toggleSubscript().run() },
      { name: 'superscript', label: 'Superskrip', symbol: 'X²', isActive: () => editor.value?.isActive('superscript') ?? false, run: () => editor.value?.chain().focus().toggleSuperscript().run() },
    ]
  : [])
</script>
