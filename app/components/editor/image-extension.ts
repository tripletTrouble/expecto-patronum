import { Node } from '@tiptap/core'

export const UploadedImage = Node.create({
  name: 'uploadedImage',
  inline: true,
  group: 'inline',
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
    }
  },

  parseHTML() {
    return [{ tag: 'img[src]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', HTMLAttributes]
  },
})
