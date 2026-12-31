<template>
  <NodeViewWrapper
    as="span"
    class="math-formula-node"
    @click="selectFormula"
  >
    <MathFormulaView :latex="node.attrs.latex" />
  </NodeViewWrapper>
</template>

<script setup lang="ts">
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/vue-3'

import MathFormulaView from './MathFormulaView.vue'

const props = defineProps<NodeViewProps>()

function selectFormula(event: MouseEvent) {
  event.stopPropagation()
  const position = typeof props.getPos === 'function' ? props.getPos() : props.getPos
  if (typeof position === 'number') props.editor.commands.setNodeSelection(position)
}
</script>
