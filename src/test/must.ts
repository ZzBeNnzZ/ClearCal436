/** Test helper: unwrap a value that the fixture guarantees, failing loudly instead of using a non-null assertion. */
export function must<T>(value: T | null | undefined, what = 'value'): T {
  if (value === null || value === undefined) throw new Error(`Expected ${what} to exist`)
  return value
}
