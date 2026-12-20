import { describe, expect, it } from 'vitest'

import {
  optionEditorTitle,
  questionEditTitle,
  questionEditorTitle,
} from '../../app/components/teacher/questions/question-editor-utils'

describe('question editor block labels', () => {
  it('builds a creation title from the selected category path', () => {
    expect(questionEditorTitle(['Matematika', 'Aljabar'])).toBe('Buat soal di Matematika - Aljabar')
  })

  it('uses a generic creation title when no category path is available', () => {
    expect(questionEditorTitle([])).toBe('Buat soal')
  })

  it('builds an edit title from the selected category path', () => {
    expect(questionEditTitle(['Matematika', 'Aljabar'])).toBe('Ubah soal di Matematika - Aljabar')
  })

  it('names option dialogs by question type and position', () => {
    expect(optionEditorTitle('SINGLE', 0)).toBe('Edit opsi 1')
    expect(optionEditorTitle('TRUE_FALSE', 1)).toBe('Edit pernyataan 2')
    expect(optionEditorTitle('MATCHING', 0, 'LEFT')).toBe('Edit kiri 1')
    expect(optionEditorTitle('MATCHING', 1, 'RIGHT')).toBe('Edit kanan 1')
  })
})
