import { describe, expect, it } from 'vitest'

import {
  optionEditorTitle,
  optionLabel,
  questionEditTitle,
  questionEditorTitle,
  questionTypeLabel,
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

  it('labels every question type for workspace badges', () => {
    expect(questionTypeLabel('SINGLE')).toBe('Pilihan ganda')
    expect(questionTypeLabel('MULTIPLE')).toBe('Pilihan ganda complex')
    expect(questionTypeLabel('MATCHING')).toBe('Mencocokkan')
    expect(questionTypeLabel('TRUE_FALSE')).toBe('Benar atau Salah')
  })

  it('labels answer options with letters', () => {
    expect(optionLabel(0)).toBe('A')
    expect(optionLabel(1)).toBe('B')
    expect(optionLabel(2)).toBe('C')
    expect(optionLabel(25)).toBe('Z')
  })
})
