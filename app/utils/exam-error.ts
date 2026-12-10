export function examErrorDetails(error: unknown) {
  const fallback = 'Ujian belum dapat disimpan. Silakan periksa kembali isian Anda.'
  if (!error || typeof error !== 'object' || !('data' in error)) return { message: fallback, fields: {} }

  const data = error.data as { message?: string, data?: { fieldErrors?: Record<string, string[]> } } | undefined
  const fields = Object.fromEntries(Object.entries(data?.data?.fieldErrors ?? {}).map(([key, messages]) => [key, messages[0] ?? 'Data tidak valid']))
  return { message: data?.message ?? fallback, fields }
}
