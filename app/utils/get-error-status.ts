export function getErrorStatus(error: unknown) {
  if (!error || typeof error !== 'object') return undefined
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode
  if ('status' in error && typeof error.status === 'number') return error.status
  if ('data' in error && error.data && typeof error.data === 'object' && 'statusCode' in error.data && typeof error.data.statusCode === 'number') return error.data.statusCode
  return undefined
}
