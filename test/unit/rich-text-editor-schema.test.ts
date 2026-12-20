import { describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import Document from '@tiptap/extension-document'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import Bold from '@tiptap/extension-bold'
import Italic from '@tiptap/extension-italic'
import Underline from '@tiptap/extension-underline'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { TableKit } from '@tiptap/extension-table'

import { UploadedImage } from '../../app/components/editor/image-extension'
import { sanitizeEditorContent } from '../../app/components/editor/rich-text-editor-utils'

describe('compact rich text editor schema', () => {
  it('initializes with a block-compatible schema and emits inline-safe HTML', () => {
    const editor = new Editor({
      extensions: [Document, Paragraph, Text, Bold, Italic, Underline, Subscript, Superscript, UploadedImage],
      content: {
        type: 'doc',
        content: [{
          type: 'paragraph',
          content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'Opsi' }],
        }],
      },
    })

    expect(editor.schema.topNodeType.contentMatch.defaultType?.name).toBe('paragraph')
    expect(sanitizeEditorContent('<p><strong>Opsi</strong></p>', 'option')).toBe('<strong>Opsi</strong>')
    editor.commands.insertContent({ type: 'uploadedImage', attrs: { src: '/api/media/abcdefghijklmnopqrstuvwxyz123456.webp', alt: 'diagram' } })
    const imageNode = editor.getJSON().content?.[0]?.content?.find(node => node.type === 'uploadedImage')
    expect(imageNode).toMatchObject({
      type: 'uploadedImage',
      attrs: { src: '/api/media/abcdefghijklmnopqrstuvwxyz123456.webp', alt: 'diagram' },
    })
    editor.destroy()
  })

  it('supports inserting a table in the full editor schema', () => {
    const editor = new Editor({
      extensions: [Document, Paragraph, Text, TableKit.configure({ table: { resizable: false } })],
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })

    expect(editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })).toBe(true)
    expect(editor.getJSON().content?.[0]).toMatchObject({
      type: 'table',
      content: [
        { type: 'tableRow', content: [{ type: 'tableHeader' }, { type: 'tableHeader' }] },
        { type: 'tableRow', content: [{ type: 'tableCell' }, { type: 'tableCell' }] },
      ],
    })
    editor.destroy()
  })

  it('supports adding and deleting table rows and columns', () => {
    const editor = new Editor({
      extensions: [Document, Paragraph, Text, TableKit.configure({ table: { resizable: false } })],
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    })

    editor.commands.insertTable({ rows: 2, cols: 2, withHeaderRow: true })
    expect(editor.commands.addRowAfter()).toBe(true)
    expect(editor.commands.addColumnAfter()).toBe(true)
    expect(editor.commands.deleteRow()).toBe(true)
    expect(editor.commands.deleteColumn()).toBe(true)
    expect(editor.getJSON().content?.[0]?.content).toHaveLength(2)
    expect(editor.getJSON().content?.[0]?.content?.[0]?.content).toHaveLength(2)
    expect(editor.commands.deleteTable()).toBe(true)
    expect(editor.getJSON().content).toHaveLength(1)
    expect(editor.getJSON().content?.[0]?.type).toBe('paragraph')
    editor.destroy()
  })
})
