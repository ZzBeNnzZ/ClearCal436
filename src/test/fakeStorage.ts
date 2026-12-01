/** In-memory Storage for tests. `failWith` makes the next calls of a method throw a DOMException. */
export class FakeStorage implements Storage {
  private map = new Map<string, string>()
  failWith: Partial<Record<'getItem' | 'setItem', string>> = {}

  get length(): number {
    return this.map.size
  }
  clear(): void {
    this.map.clear()
  }
  getItem(key: string): string | null {
    if (this.failWith.getItem) throw new DOMException('blocked', this.failWith.getItem)
    return this.map.get(key) ?? null
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  setItem(key: string, value: string): void {
    if (this.failWith.setItem) throw new DOMException('blocked', this.failWith.setItem)
    this.map.set(key, value)
  }
}
