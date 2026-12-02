import { handleSchedulerRequest, type SchedulerInput } from './schedulerProtocol'

// Dedicated worker entry: one request in, one reply out. All logic lives in `handleSchedulerRequest`.
const scope = self as unknown as { onmessage: ((event: MessageEvent<SchedulerInput>) => void) | null; postMessage: (message: unknown) => void }
scope.onmessage = (event) => {
  scope.postMessage(handleSchedulerRequest(event.data))
}
