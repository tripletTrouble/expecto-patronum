import { computed, onBeforeUnmount, ref } from 'vue'
import type { QuestionAnswer } from '../components/exam/question-player'

export const AUTOSAVE_DEBOUNCE_MS = 350
const RETRY_DELAYS_MS = [500, 1_000, 2_000, 4_000, 8_000] as const

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'retrying' | 'offline' | 'failed'
export type AutosaveRequest = (questionId: string, response: QuestionAnswer) => Promise<{ serverTime?: string }>

type PendingSave = { response: QuestionAnswer, timer: ReturnType<typeof setTimeout> | null, version: number }

function errorStatus(error: unknown) {
  if (!error || typeof error !== 'object') return undefined
  if ('statusCode' in error && typeof error.statusCode === 'number') return error.statusCode
  if ('status' in error && typeof error.status === 'number') return error.status
  if ('data' in error && error.data && typeof error.data === 'object' && 'statusCode' in error.data && typeof error.data.statusCode === 'number') return error.data.statusCode
  return undefined
}

function isFinishedError(error: unknown) {
  return errorStatus(error) === 409
}

function isRetryableError(error: unknown) {
  const status = errorStatus(error)
  return status === undefined || status >= 500
}

export function createAutosaveQueue(options: {
  save: AutosaveRequest
  isOnline?: () => boolean
  onServerTime?: (serverTime: string) => void
  onFinished?: () => void
  debounceMs?: number
  retryDelaysMs?: readonly number[]
}) {
  const pending = new Map<string, PendingSave>()
  const failed = new Set<string>()
  const running = new Map<string, Promise<void>>()
  const waiters = new Set<() => void>()
  const status = ref<AutosaveStatus>('idle')
  const hasUnsaved = ref(false)
  const online = options.isOnline ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false)
  const debounceMs = options.debounceMs ?? AUTOSAVE_DEBOUNCE_MS
  const retryDelays = options.retryDelaysMs ?? RETRY_DELAYS_MS
  let stopped = false
  let cancelOfflineWait: (() => void) | null = null

  const notify = () => {
    if (pending.size === 0 && running.size === 0) {
      hasUnsaved.value = false
      status.value = 'saved'
    }
    if (waitForIdle()) {
      for (const resolve of waiters) resolve()
      waiters.clear()
    }
  }

  const waitForIdle = () => running.size === 0 && [...pending.keys()].every(questionId => failed.has(questionId))

  const waitForOnline = () => new Promise<boolean>((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const finish = (resumed: boolean) => {
      if (timer) clearTimeout(timer)
      cancelOfflineWait = null
      resolve(resumed)
    }
    const check = () => {
      if (stopped) return finish(false)
      if (online()) return finish(true)
      timer = setTimeout(check, 250)
    }
    cancelOfflineWait = () => finish(false)
    check()
  })

  async function run(questionId: string, item: PendingSave) {
    if (stopped || item.version !== pending.get(questionId)?.version) return
    if (running.has(questionId)) return
    pending.delete(questionId)
    running.set(questionId, Promise.resolve())
    status.value = online() ? 'saving' : 'offline'
    try {
      let attempt = 0
      while (!stopped) {
        if (!online()) {
          status.value = 'offline'
          if (!await waitForOnline() || stopped) break
        }
        try {
          const result = await options.save(questionId, item.response)
          if (result.serverTime) options.onServerTime?.(result.serverTime)
          break
        }
        catch (error: unknown) {
          if (isFinishedError(error)) {
            stopped = true
            options.onFinished?.()
            break
          }
          if (!isRetryableError(error)) {
            pending.set(questionId, item)
            failed.add(questionId)
            status.value = 'failed'
            break
          }
          status.value = 'retrying'
          const delay = retryDelays[Math.min(attempt, retryDelays.length - 1)] ?? 8_000
          attempt += 1
          await new Promise(resolve => setTimeout(resolve, delay))
        }
      }
    }
    finally {
      running.delete(questionId)
      const latest = pending.get(questionId)
      if (latest && !failed.has(questionId)) {
        latest.timer = setTimeout(() => {
          void run(questionId, latest)
        }, debounceMs)
      }
      notify()
    }
  }

  function enqueue(questionId: string, response: QuestionAnswer) {
    if (stopped) return
    failed.delete(questionId)
    const existing = pending.get(questionId)
    if (existing?.timer) clearTimeout(existing.timer)
    const item: PendingSave = { response, timer: null, version: (existing?.version ?? 0) + 1 }
    pending.set(questionId, item)
    hasUnsaved.value = true
    status.value = online() ? 'saving' : 'offline'
    item.timer = setTimeout(() => {
      void run(questionId, item)
    }, debounceMs)
  }

  async function flush(timeoutMs = Number.POSITIVE_INFINITY) {
    for (const item of pending.values()) {
      if (item.timer) clearTimeout(item.timer)
      item.timer = null
    }
    for (const [questionId, item] of pending) {
      if (!failed.has(questionId)) void run(questionId, item)
    }
    const waitForCompletion = new Promise<boolean>((resolve) => {
      if (waitForIdle()) {
        resolve(failed.size === 0)
        return
      }
      waiters.add(() => resolve(failed.size === 0))
    })
    if (!Number.isFinite(timeoutMs)) return waitForCompletion
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null
    const timeout = new Promise<boolean>((resolve) => {
      timeoutHandle = setTimeout(() => {
        stop()
        resolve(false)
      }, Math.max(0, timeoutMs))
    })
    const result = await Promise.race([waitForCompletion, timeout])
    if (timeoutHandle) clearTimeout(timeoutHandle)
    return result
  }

  function stop() {
    stopped = true
    cancelOfflineWait?.()
    cancelOfflineWait = null
    for (const item of pending.values()) if (item.timer) clearTimeout(item.timer)
    pending.clear()
    failed.clear()
    notify()
  }

  return { status: computed(() => status.value), hasUnsaved: computed(() => hasUnsaved.value), enqueue, flush, stop }
}

export function useExamAutosave(options: Omit<Parameters<typeof createAutosaveQueue>[0], 'save'> & { code: string }) {
  const queue = createAutosaveQueue({
    ...options,
    save: (questionId, response) => $fetch<{ serverTime?: string }>(`/api/exam/${encodeURIComponent(options.code)}/${encodeURIComponent(questionId)}`, { method: 'PUT', body: { response } }),
  })
  const beforeUnload = (event: BeforeUnloadEvent) => {
    if (!queue.hasUnsaved.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  if (import.meta.client) window.addEventListener('beforeunload', beforeUnload)
  onBeforeUnmount(() => {
    if (import.meta.client) window.removeEventListener('beforeunload', beforeUnload)
    queue.stop()
  })
  return queue
}
