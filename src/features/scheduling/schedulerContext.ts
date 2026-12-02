import { createContext, useContext } from 'react'
import type { SchedulerInput, SchedulerOutput } from './schedulerProtocol'

export interface SchedulerHandle {
  /** Settles once with the reply, an error, or a cancellation. */
  promise: Promise<SchedulerOutput>
  /** Stops the work. The promise then settles as cancelled. */
  cancel: () => void
}

/** Starts one generation. The real implementation uses a Web Worker; tests provide an in-process one. */
export interface Scheduler {
  start: (input: SchedulerInput) => SchedulerHandle
}

/** Every request gets its own worker, so cancelling is simply terminating it and nothing stale can come back. */
export const workerScheduler: Scheduler = {
  start(input) {
    if (typeof Worker === 'undefined') {
      return { promise: Promise.resolve({ ok: false, message: 'Background scheduling is not available in this browser.' }), cancel: () => undefined }
    }
    const worker = new Worker(new URL('./scheduler.worker.ts', import.meta.url), { type: 'module' })
    let settle: (output: SchedulerOutput) => void = () => undefined
    const promise = new Promise<SchedulerOutput>((resolve) => {
      settle = resolve
    })
    worker.onmessage = (event: MessageEvent<SchedulerOutput>) => {
      worker.terminate()
      settle(event.data)
    }
    worker.onerror = () => {
      worker.terminate()
      settle({ ok: false, message: 'Schedule generation stopped unexpectedly. Your calendar is unchanged.' })
    }
    worker.postMessage(input)
    return {
      promise,
      cancel: () => {
        worker.terminate()
        settle({ ok: false, message: 'Cancelled', cancelled: true })
      },
    }
  },
}

export const SchedulerContext = createContext<Scheduler>(workerScheduler)

export function useScheduler(): Scheduler {
  return useContext(SchedulerContext)
}
