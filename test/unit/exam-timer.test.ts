import { describe, expect, it, vi } from 'vitest'
import { createExamTimer, formatExamTime } from '../../app/composables/useExamTimer'

describe('exam timer', () => {
  it('accounts for a device clock that is ahead of the server', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })

    timer.sync({
      deadlineAt: '2026-01-01T10:01:00.000Z',
      serverTime: '2026-01-01T09:59:00.000Z',
    })

    expect(timer.remainingMs.value).toBe(120_000)
    deviceNow += 30_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(90_000)
  })

  it('accounts for a device clock that is behind the server', () => {
    const deviceNow = Date.parse('2026-01-01T09:58:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })

    timer.sync({
      deadlineAt: '2026-01-01T10:01:00.000Z',
      serverTime: '2026-01-01T10:00:00.000Z',
    })

    expect(timer.remainingMs.value).toBe(60_000)
  })

  it('uses a later server response to correct a device clock jump', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })
    timer.sync({ deadlineAt: '2026-01-01T10:10:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 5 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(5 * 60_000)

    deviceNow += 10 * 60_000
    timer.syncServerTime('2026-01-01T10:06:00.000Z')
    expect(timer.remainingMs.value).toBe(4 * 60_000)
  })

  it('allows a later server response to correct a forward device-clock jump', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })
    timer.sync({ deadlineAt: '2026-01-01T10:10:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 5 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(5 * 60_000)

    timer.syncServerTime('2026-01-01T10:01:00.000Z')
    expect(timer.remainingMs.value).toBe(9 * 60_000)
  })

  it('does not expire early when the wall clock jumps past the deadline', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    let monotonicNow = 1_000
    const onExpire = vi.fn()
    const timer = createExamTimer({ now: () => deviceNow, monotonicNow: () => monotonicNow, onExpire })
    timer.sync({ deadlineAt: '2026-01-01T10:10:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 15 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(10 * 60_000)
    expect(timer.expired.value).toBe(false)
    expect(onExpire).not.toHaveBeenCalled()

    monotonicNow += 10 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(0)
    expect(timer.expired.value).toBe(true)
    expect(onExpire).toHaveBeenCalledOnce()
  })

  it('recalculates after a long sleep instead of counting down ticks', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })
    timer.sync({ deadlineAt: '2026-01-01T10:30:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 20 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(10 * 60_000)
  })

  it('does not extend the countdown when the device clock moves backward', () => {
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow })
    timer.sync({ deadlineAt: '2026-01-01T10:05:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(4 * 60_000)
    deviceNow -= 10 * 60_000
    timer.tick()
    expect(timer.remainingMs.value).toBe(4 * 60_000)
  })

  it('reports warning thresholds and formats hours', () => {
    const timer = createExamTimer({ now: () => Date.parse('2026-01-01T10:00:00.000Z') })
    timer.sync({ deadlineAt: '2026-01-01T10:05:00.000Z', serverTime: '2026-01-01T10:00:00.000Z' })
    expect(timer.warning.value).toBe('five-minutes')
    expect(timer.formatted.value).toBe('05:00')

    timer.sync({ deadlineAt: '2026-01-01T10:00:45.000Z', serverTime: '2026-01-01T10:00:00.000Z' })
    expect(timer.warning.value).toBe('one-minute')
    expect(timer.formatted.value).toBe('00:45')
    expect(formatExamTime(60 * 60_000 + 2_000)).toBe('1:00:02')
  })

  it('fires expiry once even when the clock is ticked repeatedly', () => {
    const onExpire = vi.fn()
    let deviceNow = Date.parse('2026-01-01T10:00:00.000Z')
    const timer = createExamTimer({ now: () => deviceNow, onExpire })
    timer.sync({ deadlineAt: '2026-01-01T10:00:01.000Z', serverTime: '2026-01-01T10:00:00.000Z' })

    deviceNow += 1_000
    timer.tick()
    timer.tick()
    expect(timer.expired.value).toBe(true)
    expect(onExpire).toHaveBeenCalledOnce()
  })
})
