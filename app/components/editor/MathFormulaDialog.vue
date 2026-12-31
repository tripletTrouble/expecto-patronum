<template>
  <UModal
    v-model:open="open"
    title="Sisipkan rumus"
    :ui="{ overlay: 'z-[90]', content: 'z-[100] sm:max-w-3xl', body: 'overflow-y-auto' }"
  >
    <template #body>
      <form
        class="space-y-4"
        @submit.prevent="insert"
      >
        <p class="text-sm text-muted">
          Pilih simbol atau tulis rumus LaTeX secara langsung.
        </p>
        <div
          class="space-y-3"
          aria-label="Simbol matematika"
        >
          <div
            v-for="group in symbolGroups"
            :key="group.label"
          >
            <p class="mb-1.5 text-xs font-medium text-muted">
              {{ group.label }}
            </p>
            <div
              class="flex flex-wrap gap-1.5"
              role="group"
              :aria-label="group.label"
            >
              <button
                v-for="symbol in group.symbols"
                :key="symbol.label"
                type="button"
                class="min-h-9 min-w-10 rounded-md border border-default bg-elevated px-2 text-sm text-highlighted hover:bg-accented focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                :title="symbol.label"
                :aria-label="symbol.label"
                @click="insertSymbol(symbol.before, symbol.after)"
              >
                <svg
                  v-if="symbol.label === 'Pecahan'"
                  aria-hidden="true"
                  class="mx-auto size-5"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <rect
                    x="7"
                    y="1.5"
                    width="6"
                    height="5"
                    rx="0.5"
                  />
                  <path d="M3.5 10h13" />
                  <rect
                    x="7"
                    y="13.5"
                    width="6"
                    height="5"
                    rx="0.5"
                  />
                </svg>
                <template v-else>
                  {{ symbol.display }}
                </template>
              </button>
            </div>
          </div>
        </div>
        <div>
          <label
            for="math-latex"
            class="mb-1.5 block text-sm font-medium text-highlighted"
          >Rumus LaTeX</label>
          <textarea
            id="math-latex"
            ref="latexInput"
            v-model="latex"
            autofocus
            rows="4"
            :maxlength="MAX_LATEX_LENGTH"
            placeholder="Contoh: x^2 + y^2 = z^2"
            class="w-full rounded-md border border-default bg-default p-3 font-mono text-sm text-highlighted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            :aria-invalid="!!error"
            :aria-describedby="error ? 'math-error' : 'math-hint'"
            @input="error = ''"
          />
          <p
            id="math-hint"
            class="text-xs text-muted"
          >
            {{ latex.length }}/{{ MAX_LATEX_LENGTH }} karakter
          </p>
          <p
            v-if="error"
            id="math-error"
            class="mt-1 text-sm text-error"
            role="alert"
          >
            {{ error }}
          </p>
        </div>
        <div
          class="rounded-md border border-default bg-elevated p-4"
          aria-live="polite"
        >
          <p class="mb-2 text-xs font-medium text-muted">
            Pratinjau
          </p>
          <!-- KaTeX output is generated locally with trust disabled. -->
          <!-- eslint-disable vue/no-v-html -->
          <div
            v-if="preview.success"
            class="overflow-x-auto text-highlighted"
            v-html="preview.html"
          />
          <!-- eslint-enable vue/no-v-html -->
          <p
            v-else
            class="text-sm text-muted"
          >
            {{ latex ? preview.error : 'Pratinjau rumus akan muncul di sini.' }}
          </p>
        </div>
        <div class="flex justify-end gap-2">
          <UButton
            type="button"
            color="neutral"
            variant="ghost"
            @click="open = false"
          >
            Batal
          </UButton>
          <UButton type="submit">
            {{ actionLabel }}
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import 'katex/dist/katex.min.css'

import { MAX_LATEX_LENGTH, renderMath } from '../../utils/math-renderer'

const props = withDefaults(defineProps<{
  initialLatex?: string
}>(), {
  initialLatex: '',
})
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ insert: [latex: string] }>()
const latex = ref('')
const latexInput = ref<HTMLTextAreaElement | null>(null)
const error = ref('')
const actionLabel = computed(() => props.initialLatex ? 'Perbarui rumus' : 'Sisipkan')

watch(open, async (isOpen) => {
  if (!isOpen) return
  latex.value = props.initialLatex
  error.value = ''
  await nextTick()
  latexInput.value?.focus()
  latexInput.value?.setSelectionRange(latex.value.length, latex.value.length)
})

const symbolGroups = [
  { label: 'Struktur', symbols: [
    { label: 'Pecahan', display: '', before: '\\frac{', after: '}{}' },
    { label: 'Pangkat', display: 'xⁿ', before: '^{', after: '}' },
    { label: 'Subskrip', display: 'xₙ', before: '_{', after: '}' },
    { label: 'Akar', display: '√x', before: '\\sqrt{', after: '}' },
    { label: 'Akar pangkat n', display: 'ⁿ√x', before: '\\sqrt[]{', after: '}' },
    { label: 'Jumlah', display: '∑', before: '\\sum_{', after: '}^{}' },
    { label: 'Produk', display: '∏', before: '\\prod_{', after: '}^{}' },
    { label: 'Integral', display: '∫', before: '\\int_{', after: '}^{}' },
    { label: 'Limit', display: 'lim', before: '\\lim_{', after: '}' },
    { label: 'Matriks', display: '[matrix]', before: '\\begin{bmatrix}', after: '\\end{bmatrix}' },
  ] },
  { label: 'Operasi dan relasi', symbols: [
    { label: 'Tambah kurang', display: '±', before: '\\pm ', after: '' },
    { label: 'Kali', display: '×', before: '\\times ', after: '' },
    { label: 'Bagi', display: '÷', before: '\\div ', after: '' },
    { label: 'Tidak sama dengan', display: '≠', before: '\\ne ', after: '' },
    { label: 'Kurang dari atau sama dengan', display: '≤', before: '\\le ', after: '' },
    { label: 'Lebih dari atau sama dengan', display: '≥', before: '\\ge ', after: '' },
    { label: 'Mendekati', display: '≈', before: '\\approx ', after: '' },
    { label: 'Tak hingga', display: '∞', before: '\\infty ', after: '' },
    { label: 'Panah kanan', display: '→', before: '\\to ', after: '' },
  ] },
  { label: 'Huruf dan fungsi', symbols: [
    { label: 'Alfa', display: 'α', before: '\\alpha ', after: '' },
    { label: 'Beta', display: 'β', before: '\\beta ', after: '' },
    { label: 'Gamma', display: 'γ', before: '\\gamma ', after: '' },
    { label: 'Delta', display: 'δ', before: '\\delta ', after: '' },
    { label: 'Teta', display: 'θ', before: '\\theta ', after: '' },
    { label: 'Pi', display: 'π', before: '\\pi ', after: '' },
    { label: 'Sinus', display: 'sin', before: '\\sin ', after: '' },
    { label: 'Kosinus', display: 'cos', before: '\\cos ', after: '' },
    { label: 'Tangen', display: 'tan', before: '\\tan ', after: '' },
    { label: 'Logaritma', display: 'log', before: '\\log ', after: '' },
    { label: 'Logaritma natural', display: 'ln', before: '\\ln ', after: '' },
  ] },
]

const preview = computed(() => renderMath(latex.value))

async function insertSymbol(before: string, after: string) {
  const input = latexInput.value
  if (!input) return
  const start = input.selectionStart
  const end = input.selectionEnd
  const value = latex.value.slice(0, start) + before + latex.value.slice(start, end) + after + latex.value.slice(end)
  if (value.length > MAX_LATEX_LENGTH) {
    error.value = `Rumus maksimal ${MAX_LATEX_LENGTH} karakter`
    return
  }
  latex.value = value
  error.value = ''
  await nextTick()
  input.focus()
  input.setSelectionRange(start + before.length, start + before.length + end - start)
}

function insert() {
  const value = latex.value.trim()
  const result = renderMath(value)
  if (!result.success) {
    error.value = result.error
    return
  }
  emit('insert', value)
  latex.value = ''
  error.value = ''
  open.value = false
}
</script>
