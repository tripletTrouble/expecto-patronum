import { describe, expect, it } from 'vitest'
import { getErrorStatus } from '../../app/utils/get-error-status'

describe('getErrorStatus', () => {
  it('reads common Nuxt error status shapes', () => {
    expect(getErrorStatus({ statusCode: 404 })).toBe(404)
    expect(getErrorStatus({ status: 409 })).toBe(409)
    expect(getErrorStatus({ data: { statusCode: 503 } })).toBe(503)
  })

  it('ignores values without a numeric status', () => {
    expect(getErrorStatus(null)).toBeUndefined()
    expect(getErrorStatus({ statusCode: '404' })).toBeUndefined()
    expect(getErrorStatus({ data: { message: 'Not found' } })).toBeUndefined()
  })
})
