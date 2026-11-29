import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A worker that receives calls and never answers, like one that has hung
// or is about to die.
class SilentWorker extends EventTarget {
  static started: SilentWorker[] = []
  terminated = false
  constructor() {
    super()
    SilentWorker.started.push(this)
  }
  postMessage() {}
  terminate() {
    this.terminated = true
  }
}

beforeEach(() => {
  SilentWorker.started = []
  vi.stubGlobal('Worker', SilentWorker)
  vi.resetModules()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('worker client', () => {
  it('rejects waiting calls with a plain message when the worker crashes, then starts afresh', async () => {
    const { getProcessor, CRASH_MESSAGE } = await import('./client')
    const call = getProcessor().describeBlob(new Blob(['x']))
    SilentWorker.started[0].dispatchEvent(new Event('error', { cancelable: true }))

    await expect(call).rejects.toMatchObject({ reason: 'crashed', message: CRASH_MESSAGE })
    expect(SilentWorker.started[0].terminated).toBe(true)

    void getProcessor().describeBlob(new Blob(['y'])).catch(() => {})
    expect(SilentWorker.started).toHaveLength(2)
  })

  it('stops a call that runs past the time limit', async () => {
    vi.useFakeTimers()
    const { getProcessor, CALL_TIMEOUT_MS } = await import('./client')
    const call = getProcessor().describeBlob(new Blob(['x']))
    const outcome = expect(call).rejects.toMatchObject({ reason: 'timed-out' })
    vi.advanceTimersByTime(CALL_TIMEOUT_MS)
    await outcome
    expect(SilentWorker.started[0].terminated).toBe(true)
  })

  it('rejects waiting calls when stopped on purpose', async () => {
    const { getProcessor, terminateProcessor } = await import('./client')
    const call = getProcessor().describeBlob(new Blob(['x']))
    terminateProcessor()
    await expect(call).rejects.toMatchObject({ reason: 'stopped' })
  })
})
