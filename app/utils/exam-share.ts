export function buildExamShareLink(baseUrl: string, code: string) {
  const origin = baseUrl.trim().replace(/\/+$/, '')
  if (!origin) return ''
  return `${origin}/exam/${encodeURIComponent(code)}`
}
