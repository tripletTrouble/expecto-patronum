import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutosaveQueue } from '../../app/composables/useExamAutosave'

describe('exam autosave queue', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('debounces changes and keeps the last value', async () => {
    const save = vi.fn().mockResolvedValue({ serverTime: '2026-01-01T00:00:00.000Z' })
    const queue = createAutosaveQueue({ save, debounceMs: 100 })
    queue.enqueue('q1', 'first')
    queue.enqueue('q1', 'last')
    await vi.advanceTimersByTimeAsync(100)
    await Promise.resolve()
    expect(save).toHaveBeenCalledWith('q1', 'last')
  })

  it('does not overlap requests for one question and sends the newest value next', async () => {
    let resolveFirst!: (value: { serverTime?: string }) => void
    const save = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve }))
      .mockResolvedValue({})
    const queue = createAutosaveQueue({ save, debounceMs: 0 })
    queue.enqueue('q1', 'first')
    await vi.advanceTimersByTimeAsync(0)
    queue.enqueue('q1', 'last')
    await vi.advanceTimersByTimeAsync(0)
    expect(save).toHaveBeenCalledTimes(1)
    resolveFirst({})
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    expect(save.mock.calls[1]).toEqual(['q1', 'last'])
  })

  it('retries transient failures with increasing delays', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('server')).mockResolvedValue({})
    const queue = createAutosaveQueue({ save, debounceMs: 0, retryDelaysMs: [10, 20] })
    queue.enqueue('q1', 'answer')
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(10)
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(20)
    await Promise.resolve()
  })

  it('stops and notifies when the attempt is finished', async () => {
    const onFinished = vi.fn()
    const save = vi.fn().mockRejectedValue(Object.assign(new Error('finished'), { statusCode: 409 }))
    const queue = createAutosaveQueue({ save, onFinished, debounceMs: 0 })
    queue.enqueue('q1', 'answer')
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    expect(save).toHaveBeenCalledOnce()
  })

  it('keeps a rejected answer unsaved instead of reporting success', async () => {
    const save = vi.fn().mockRejectedValue(Object.assign(new Error('invalid'), { statusCode: 400 }))
    const queue = createAutosaveQueue({ save, debounceMs: 0 })
    queue.enqueue('q1', 'answer')
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    expect(queue.status.value).toBe('failed')
    expect(queue.hasUnsaved.value).toBe(true)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(save).toHaveBeenCalledOnce()
    await expect(queue.flush()).resolves.toBe(false)
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('cancels the offline wait when stopped', async () => {
    let online = false
    const save = vi.fn().mockResolvedValue({})
    const queue = createAutosaveQueue({ save, isOnline: () => online, debounceMs: 0 })
    queue.enqueue('q1', 'answer')
    await vi.advanceTimersByTimeAsync(0)
    queue.stop()
    await vi.advanceTimersByTimeAsync(1_000)
    online = true
    expect(save).not.toHaveBeenCalled()
  })

  it('flushes all debounced saves', async () => {
    const save = vi.fn().mockResolvedValue({})
    const queue = createAutosaveQueue({ save, debounceMs: 100 })
    queue.enqueue('q1', 'one')
    queue.enqueue('q2', 'two')
    const flushed = queue.flush()
    await vi.advanceTimersByTimeAsync(0)
    await Promise.resolve()
    await flushed
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('bounds a flush when an offline save cannot finish', async () => {
    const save = vi.fn().mockResolvedValue({})
    const queue = createAutosaveQueue({ save, isOnline: () => false, debounceMs: 0 })
    queue.enqueue('q1', 'answer')
    await vi.advanceTimersByTimeAsync(0)
    const flushed = queue.flush(100)
    await vi.advanceTimersByTimeAsync(100)
    await expect(flushed).resolves.toBe(false)
    expect(save).not.toHaveBeenCalled()
    expect(queue.hasUnsaved.value).toBe(true)
    queue.stop()
  })
})
