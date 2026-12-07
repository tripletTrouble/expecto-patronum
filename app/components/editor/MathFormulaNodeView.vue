<template>
  <NodeViewWrapper
    as="span"
    class="math-formula-node"
  >
    <MathFormulaView :latex="node.attrs.latex" />
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'

import MathFormulaView from './MathFormulaView.vue'

defineProps<NodeViewProps>()
</script>
