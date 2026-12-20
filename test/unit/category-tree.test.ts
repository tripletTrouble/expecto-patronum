import { describe, expect, it } from 'vitest'

import { categoryModalTitle, defaultCategoryParent, flattenCategoryOptions, getCategoryPath, hideCollapsedCategoryOptions } from '../../app/utils/category-tree'

describe('category tree options', () => {
  it('describes where a new category will be created', () => {
    expect(categoryModalTitle([], false)).toBe('Buat kategori utama')
    expect(categoryModalTitle([{ id: 'math', name: 'Matematika', parentId: null }], false)).toBe('Buat kategori pada Matematika')
    expect(categoryModalTitle([
      { id: 'math', name: 'Matematika', parentId: null },
      { id: 'algebra', name: 'Aljabar', parentId: 'math' },
    ], false)).toBe('Buat kategori pada Matematika > Aljabar')
    expect(categoryModalTitle([], true)).toBe('Ubah kategori')
  })

  it('hides descendants of collapsed categories while keeping other branches visible', () => {
    const options = flattenCategoryOptions([
      { id: 'math', name: 'Matematika', parentId: null },
      { id: 'algebra', name: 'Aljabar', parentId: 'math' },
      { id: 'linear', name: 'Persamaan Linear', parentId: 'algebra' },
      { id: 'science', name: 'Sains', parentId: null },
    ])

    expect(hideCollapsedCategoryOptions(options, new Set(['math']))).toEqual([
      options[0],
      options[3],
    ])
  })

  it('uses the active category as the parent for new categories', () => {
    expect(defaultCategoryParent('math')).toBe('math')
    expect(defaultCategoryParent()).toBeNull()
  })

  it('builds a breadcrumb path from a nested category to its root', () => {
    const categories = [
      { id: 'math', name: 'Matematika', parentId: null },
      { id: 'algebra', name: 'Aljabar', parentId: 'math' },
      { id: 'linear', name: 'Persamaan Linear', parentId: 'algebra' },
    ]

    expect(getCategoryPath(categories, 'linear')).toEqual([
      categories[0],
      categories[1],
      categories[2],
    ])
  })

  it('orders root categories and their descendants with indentation metadata', () => {
    expect(flattenCategoryOptions([
      { id: 'geometry', name: 'Geometri', parentId: 'math' },
      { id: 'math', name: 'Matematika', parentId: null },
      { id: 'algebra', name: 'Aljabar', parentId: 'math' },
    ])).toEqual([
      { id: 'math', name: 'Matematika', parentId: null, depth: 0, label: 'Matematika' },
      { id: 'algebra', name: 'Aljabar', parentId: 'math', depth: 1, label: '— Aljabar' },
      { id: 'geometry', name: 'Geometri', parentId: 'math', depth: 1, label: '— Geometri' },
    ])
  })

  it('omits a category and all descendants from move options', () => {
    expect(flattenCategoryOptions([
      { id: 'math', name: 'Matematika', parentId: null },
      { id: 'algebra', name: 'Aljabar', parentId: 'math' },
      { id: 'linear', name: 'Persamaan Linear', parentId: 'algebra' },
      { id: 'science', name: 'Sains', parentId: null },
    ], new Set(['math', 'algebra', 'linear']))).toEqual([
      { id: 'science', name: 'Sains', parentId: null, depth: 0, label: 'Sains' },
    ])
  })
})
