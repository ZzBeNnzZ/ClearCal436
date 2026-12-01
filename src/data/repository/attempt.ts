/** Run synchronous storage work behind the async contract. A throw becomes a rejection with the original error. */
export function attempt<T>(work: () => T): Promise<T> {
  return new Promise<T>((resolve) => {
    resolve(work())
  })
}
