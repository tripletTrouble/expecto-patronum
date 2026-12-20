export type CategoryTreeItem = {
  id: string
  name: string
  parentId: string | null
}

export type CategoryTreeOption = CategoryTreeItem & {
  depth: number
  label: string
}

export function defaultCategoryParent(categoryId?: string): string | null {
  return categoryId ?? null
}

export function categoryModalTitle(path: CategoryTreeItem[], editing: boolean): string {
  if (editing) return 'Ubah kategori'
  if (path.length === 0) return 'Buat kategori utama'
  return `Buat kategori pada ${path.map(category => category.name).join(' > ')}`
}

export function hideCollapsedCategoryOptions<T extends CategoryTreeOption>(
  options: T[],
  collapsedIds: ReadonlySet<string>,
): T[] {
  const byId = new Map(options.map(option => [option.id, option]))

  return options.filter((option) => {
    let parentId = option.parentId
    const visited = new Set<string>()

    while (parentId && !visited.has(parentId)) {
      if (collapsedIds.has(parentId)) return false
      visited.add(parentId)
      parentId = byId.get(parentId)?.parentId ?? null
    }

    return true
  })
}

export function getCategoryPath(categories: CategoryTreeItem[], categoryId?: string): CategoryTreeItem[] {
  const byId = new Map(categories.map(category => [category.id, category]))
  const path: CategoryTreeItem[] = []
  const visited = new Set<string>()
  let currentId = categoryId

  while (currentId && !visited.has(currentId)) {
    const category = byId.get(currentId)
    if (!category) break
    path.unshift(category)
    visited.add(currentId)
    currentId = category.parentId ?? undefined
  }

  return path
}

export function flattenCategoryOptions(
  categories: CategoryTreeItem[],
  excludedIds: ReadonlySet<string> = new Set(),
): CategoryTreeOption[] {
  const byParent = new Map<string | null, CategoryTreeItem[]>()
  const visibleCategories = categories.filter(category => !excludedIds.has(category.id))

  for (const category of visibleCategories) {
    const siblings = byParent.get(category.parentId) ?? []
    siblings.push(category)
    byParent.set(category.parentId, siblings)
  }

  for (const siblings of byParent.values()) siblings.sort((left, right) => left.name.localeCompare(right.name, 'id'))

  const result: CategoryTreeOption[] = []
  const visited = new Set<string>()

  function visit(parentId: string | null, depth: number) {
    for (const category of byParent.get(parentId) ?? []) {
      if (visited.has(category.id)) continue
      visited.add(category.id)
      result.push({ ...category, depth, label: `${'— '.repeat(depth)}${category.name}` })
      visit(category.id, depth + 1)
    }
  }

  visit(null, 0)

  for (const category of visibleCategories) {
    if (!visited.has(category.id)) {
      visited.add(category.id)
      result.push({ ...category, depth: 0, label: category.name })
      visit(category.id, 1)
    }
  }

  return result
}
