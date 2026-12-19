export type MatchingPair = {
  leftId: string
  rightId: string
}

export type MatchingBox = {
  left: number
  right: number
  top: number
  height: number
}

function orderPairs(pairs: readonly MatchingPair[], leftIds: readonly string[]) {
  const order = new Map(leftIds.map((id, index) => [id, index]))
  return [...pairs].sort((a, b) => (order.get(a.leftId) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.leftId) ?? Number.MAX_SAFE_INTEGER))
}

export function normalizeMatchingPairs(answer: unknown, leftIds: readonly string[], rightIds: readonly string[]) {
  if (!Array.isArray(answer)) return []
  const validLeftIds = new Set(leftIds)
  const validRightIds = new Set(rightIds)
  const usedLeft = new Set<string>()
  const usedRight = new Set<string>()
  const pairs: MatchingPair[] = []

  for (const value of answer) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue
    const leftId = 'leftId' in value && typeof value.leftId === 'string' ? value.leftId : null
    const rightId = 'rightId' in value && typeof value.rightId === 'string' ? value.rightId : null
    if (!leftId || !rightId || !validLeftIds.has(leftId) || !validRightIds.has(rightId) || usedLeft.has(leftId) || usedRight.has(rightId)) continue
    usedLeft.add(leftId)
    usedRight.add(rightId)
    pairs.push({ leftId, rightId })
  }

  return orderPairs(pairs, leftIds)
}

export function connectMatchingPair(pairs: readonly MatchingPair[], leftId: string, rightId: string, leftIds: readonly string[], rightIds: readonly string[]) {
  if (!leftIds.includes(leftId) || !rightIds.includes(rightId)) return [...pairs]
  const current = normalizeMatchingPairs(pairs, leftIds, rightIds)
  const existing = current.find(pair => pair.leftId === leftId)
  if (existing?.rightId === rightId) return current.filter(pair => pair.leftId !== leftId)
  const next = current.filter(pair => pair.leftId !== leftId && pair.rightId !== rightId)
  next.push({ leftId, rightId })
  return orderPairs(next, leftIds)
}

export function removeMatchingPair(pairs: readonly MatchingPair[], itemId: string, leftIds: readonly string[], rightIds: readonly string[]) {
  return normalizeMatchingPairs(pairs, leftIds, rightIds).filter(pair => pair.leftId !== itemId && pair.rightId !== itemId)
}

export function calculateMatchingLines(
  pairs: readonly MatchingPair[],
  board: MatchingBox,
  getLeft: (id: string) => MatchingBox | undefined,
  getRight: (id: string) => MatchingBox | undefined,
) {
  return pairs.flatMap((pair) => {
    const left = getLeft(pair.leftId)
    const right = getRight(pair.rightId)
    if (!left || !right) return []
    return [{
      x1: left.right - board.left,
      y1: left.top + left.height / 2 - board.top,
      x2: right.left - board.left,
      y2: right.top + right.height / 2 - board.top,
    }]
  })
}
