import { proxy, releaseProxy, transfer, wrap, type Remote } from 'comlink'
import type { ProcessingApi } from './processing-api'

// `proxy` wraps a callback so the worker can call it, e.g. for progress.
export { proxy, transfer }
export type {
  Attempt,
  AutoCropOptions,
  AutoCropProblem,
  AutoCropResult,
  Face,
  FaceDetection,
  FitSizeOptions,
  FitSizeResult,
  BlobInfo,
  Capabilities,
  CompressOptions,
  ImageInfo,
  PageRef,
  PdfInfo,
  ProcessingApi,
  Rect,
  ResizedImage,
  ResizeOptions,
  SignatureOptions,
  SignatureProblem,
  SignatureResult,
  SizeTargetOptions,
  SizeTargetResult,
} from './processing-api'
export { COMPRESSION_LEVELS, type CompressionLevelId } from './compression-levels'

// Every call on the returned object is async and runs in the worker:
//
//   const processor = getProcessor()
//   const info = await processor.describeBlob(file)
//
// The worker starts on first use and is shared by the whole app.
export type Processor = Remote<ProcessingApi>

// Why a call failed without the worker answering it.
export class WorkerStoppedError extends Error {
  readonly reason: 'crashed' | 'timed-out' | 'stopped'

  constructor(message: string, reason: WorkerStoppedError['reason']) {
    super(message)
    this.name = 'WorkerStoppedError'
    this.reason = reason
  }
}

export const CRASH_MESSAGE =
  'The tool stopped unexpectedly, usually because the device ran out of memory. Close other apps and browser tabs, then try again, or use a smaller file.'
const TIMEOUT_MESSAGE =
  'This took far too long and was stopped. Try again, or use a smaller file or fewer pages.'

// Longest any one call may run. Compressing a long scanned PDF on a slow
// phone can take a minute or two; a call still running after this is stuck.
export const CALL_TIMEOUT_MS = 5 * 60_000

interface Session {
  worker: Worker
  remote: Processor
  guarded: Processor
  // Rejects every call still waiting when the worker dies or is stopped.
  fail: (error: WorkerStoppedError) => void
}

let session: Session | undefined

function startSession(): Session {
  const worker = new Worker(new URL('./processing.worker.ts', import.meta.url), {
    type: 'module',
    name: 'formready-processing',
  })
  const remote = wrap<ProcessingApi>(worker)
  const waiting = new Set<(error: WorkerStoppedError) => void>()

  const current: Session = {
    worker,
    remote,
    guarded: undefined as unknown as Processor,
    fail(error) {
      for (const reject of waiting) reject(error)
      waiting.clear()
      // Retire this worker; the next getProcessor() starts a fresh one.
      remote[releaseProxy]()
      worker.terminate()
      if (session === current) session = undefined
    },
  }

  // An error the worker did not catch, or a message it could not read,
  // means calls in flight will never be answered.
  worker.addEventListener('error', (event) => {
    event.preventDefault()
    current.fail(new WorkerStoppedError(CRASH_MESSAGE, 'crashed'))
  })
  worker.addEventListener('messageerror', () => current.fail(new WorkerStoppedError(CRASH_MESSAGE, 'crashed')))

  // Every method call races the worker's answer against the worker dying
  // and against the time limit.
  current.guarded = new Proxy(remote, {
    get(target, name) {
      const member = Reflect.get(target, name)
      if (typeof name === 'symbol' || typeof member !== 'function') return member
      return (...args: unknown[]) =>
        new Promise((resolve, reject) => {
          const stop = (error: WorkerStoppedError) => {
            clearTimeout(timer)
            reject(error)
          }
          const timer = setTimeout(
            () => current.fail(new WorkerStoppedError(TIMEOUT_MESSAGE, 'timed-out')),
            CALL_TIMEOUT_MS,
          )
          waiting.add(stop)
          ;(member as (...callArgs: unknown[]) => Promise<unknown>)(...args).then(
            (value) => {
              waiting.delete(stop)
              clearTimeout(timer)
              resolve(value)
            },
            (error: unknown) => {
              waiting.delete(stop)
              clearTimeout(timer)
              reject(error)
            },
          )
        })
    },
  }) as Processor

  return current
}

export function getProcessor(): Processor {
  session ??= startSession()
  return session.guarded
}

// Stops the worker, for example to abandon a long compression. Calls still
// waiting reject with a WorkerStoppedError. The next getProcessor() starts
// a fresh worker.
export function terminateProcessor(): void {
  session?.fail(new WorkerStoppedError('Stopped.', 'stopped'))
}
