<template>
  <!-- KaTeX output is generated locally with trust disabled. -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <span
    v-if="result.success"
    class="math-formula"
    v-html="result.html"
  />
  <span
    v-else
    class="math-formula math-formula--error"
    role="img"
    :aria-label="result.error"
  >
    ⚠ {{ result.error }}
  </span>
</template>

<script setup lang="ts">
import 'katex/dist/katex.min.css'
import { computed } from 'vue'

import { renderMath } from '../../utils/math-renderer'

const props = defineProps<{ latex: string }>()
const result = computed(() => renderMath(props.latex))
</script>
