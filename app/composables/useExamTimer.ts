import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

export const EXAM_TIMER_TICK_MS = 250
export const FIVE_MINUTES_MS = 5 * 60 * 1_000
export const ONE_MINUTE_MS = 60 * 1_000

export type ExamTimerWarning = 'none' | 'five-minutes' | 'one-minute'

type TimerValue = string | number | Date

function timestamp(value: TimerValue) {
  const result = value instanceof Date
    ? value.getTime()
    : typeof value === 'number'
      ? value
      : Date.parse(value)
  return Number.isFinite(result) ? result : null
}

function warningFor(remainingMs: number): ExamTimerWarning {
  if (remainingMs <= ONE_MINUTE_MS) return 'one-minute'
  if (remainingMs <= FIVE_MINUTES_MS) return 'five-minutes'
  return 'none'
}

export function formatExamTime(remainingMs: number) {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1_000))
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function createExamTimer(options: {
  now?: () => number
  monotonicNow?: () => number
  onExpire?: () => void
  tickMs?: number
}) {
  const monotonicNow = options.monotonicNow ?? options.now ?? (() => globalThis.performance?.now() ?? Date.now())
  const remainingMs = ref(0)
  const warning = ref<ExamTimerWarning>('none')
  const expired = ref(false)
  let deadlineMs: number | null = null
  let lastRemainingMs: number | null = null
  let serverAnchorMs: number | null = null
  let monotonicAnchorMs: number | null = null
  let latestServerTimeMs: number | null = null
  let interval: ReturnType<typeof setInterval> | null = null

  function tick() {
    if (deadlineMs === null || serverAnchorMs === null || monotonicAnchorMs === null) return
    const serverNowMs = serverAnchorMs + (monotonicNow() - monotonicAnchorMs)
    const calculatedRemainingMs = Math.max(0, deadlineMs - serverNowMs)
    lastRemainingMs = lastRemainingMs === null
      ? calculatedRemainingMs
      : Math.min(lastRemainingMs, calculatedRemainingMs)
    remainingMs.value = lastRemainingMs
    warning.value = warningFor(remainingMs.value)
    if (remainingMs.value === 0 && !expired.value) {
      expired.value = true
      options.onExpire?.()
    }
  }

  function sync(input: { deadlineAt?: TimerValue, serverTime: TimerValue }) {
    const serverTimeMs = timestamp(input.serverTime)
    if (input.deadlineAt !== undefined) {
      const nextDeadlineMs = timestamp(input.deadlineAt)
      if (nextDeadlineMs !== null) deadlineMs = nextDeadlineMs
    }
    if (serverTimeMs !== null && (latestServerTimeMs === null || serverTimeMs >= latestServerTimeMs)) {
      latestServerTimeMs = serverTimeMs
      serverAnchorMs = serverTimeMs
      monotonicAnchorMs = monotonicNow()
      // A fresh server response is the authority for correcting a device clock
      // jump. The clamp still applies between responses.
      lastRemainingMs = null
    }
    tick()
  }

  function syncServerTime(serverTime: TimerValue) {
    sync({ serverTime })
  }

  function start() {
    if (interval) return
    tick()
    interval = setInterval(tick, options.tickMs ?? EXAM_TIMER_TICK_MS)
  }

  function stop() {
    if (!interval) return
    clearInterval(interval)
    interval = null
  }

  return {
    remainingMs: computed(() => remainingMs.value),
    formatted: computed(() => formatExamTime(remainingMs.value)),
    warning: computed(() => warning.value),
    expired: computed(() => expired.value),
    sync,
    syncServerTime,
    start,
    stop,
    tick,
  }
}

export function useExamTimer(options: Parameters<typeof createExamTimer>[0]) {
  const timer = createExamTimer(options)
  onMounted(timer.start)
  onBeforeUnmount(timer.stop)
  return timer
}
