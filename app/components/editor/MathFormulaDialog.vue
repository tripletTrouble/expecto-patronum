<template>
  <UModal
    v-model:open="open"
    title="Sisipkan rumus"
  >
    <template #body>
      <form
        class="space-y-4"
        @submit.prevent="insert"
      >
        <UFormField
          label="Rumus LaTeX"
          hint="Maksimal 500 karakter"
          :error="error"
        >
          <UTextarea
            v-model="latex"
            autofocus
            :rows="3"
            maxlength="500"
            placeholder="Contoh: x^2 + y^2 = z^2"
            class="w-full"
            @input="error = ''"
          />
        </UFormField>
        <div
          class="rounded-lg border border-white/15 bg-white/5 p-4"
          aria-live="polite"
        >
          <p class="mb-2 text-xs font-medium uppercase tracking-wide text-indigo-200">
            Pratinjau
          </p>
          <!-- KaTeX output is generated locally with trust disabled. The renderer validates the source and disables KaTeX trust. -->
          <!-- eslint-disable vue/no-v-html -->
          <div
            v-if="preview.success"
            class="math-preview"
            v-html="preview.html"
          />
          <!-- eslint-enable vue/no-v-html -->
          <p
            v-else
            class="text-sm text-red-300"
          >
            {{ preview.error }}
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
            Sisipkan
          </UButton>
        </div>
      </form>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import { MAX_LATEX_LENGTH, renderMath, type MathRenderResult } from '../../utils/math-renderer'

const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ insert: [latex: string] }>()
const latex = ref('')
const error = ref('')

const preview = computed<MathRenderResult>(() => renderMath(latex.value))

function insert() {
  const value = latex.value.trim()
  if (!value) {
    error.value = 'Rumus tidak boleh kosong'
    return
  }
  if (value.length > MAX_LATEX_LENGTH) {
    error.value = `Rumus maksimal ${MAX_LATEX_LENGTH} karakter`
    return
  }
  emit('insert', value)
  latex.value = ''
  error.value = ''
  open.value = false
}
</script>
