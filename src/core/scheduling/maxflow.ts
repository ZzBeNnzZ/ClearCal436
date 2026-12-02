/**
 * Dinic's maximum flow on integer capacities, with no dependency. Deterministic: edges are processed in the order they
 * were added. Capacities are whole numbers (the scheduler uses milliseconds), so results are exact.
 */
export interface EdgeHandle {
  readonly from: number
  readonly index: number
}

interface Edge {
  to: number
  /** Index of the reverse edge in `graph[to]`. */
  rev: number
  /** Remaining (residual) capacity. */
  cap: number
  original: number
}

export class FlowNetwork {
  private readonly graph: Edge[][]
  readonly nodeCount: number

  constructor(nodeCount: number) {
    this.nodeCount = nodeCount
    this.graph = Array.from({ length: nodeCount }, () => [])
  }

  addEdge(from: number, to: number, capacity: number): EdgeHandle {
    if (!(capacity >= 0) || !Number.isFinite(capacity)) throw new Error(`Invalid capacity ${String(capacity)}`)
    const forward = this.graph[from]
    const backward = this.graph[to]
    if (!forward || !backward) throw new Error('Edge endpoint out of range')
    forward.push({ to, rev: backward.length, cap: capacity, original: capacity })
    backward.push({ to: from, rev: forward.length - 1, cap: 0, original: 0 })
    return { from, index: forward.length - 1 }
  }

  /** Flow currently pushed through an edge. */
  flowOf(handle: EdgeHandle): number {
    const edge = this.graph[handle.from]?.[handle.index]
    if (!edge) throw new Error('Unknown edge')
    return edge.original - edge.cap
  }

  maxFlow(source: number, sink: number): number {
    let total = 0
    for (;;) {
      const level = this.levels(source)
      if (level[sink] === -1) return total
      const next = new Array<number>(this.nodeCount).fill(0)
      for (;;) {
        const pushed = this.push(source, sink, Infinity, level, next)
        if (pushed === 0) break
        total += pushed
      }
    }
  }

  /** Nodes reachable from `source` in the residual graph. After `maxFlow` this is the source side of the minimal minimum cut. */
  sourceSide(source: number): boolean[] {
    const seen = new Array<boolean>(this.nodeCount).fill(false)
    seen[source] = true
    const queue = [source]
    for (let head = 0; head < queue.length; head++) {
      const node = queue[head] as number
      for (const edge of this.graph[node] ?? []) {
        if (edge.cap > 0 && !seen[edge.to]) {
          seen[edge.to] = true
          queue.push(edge.to)
        }
      }
    }
    return seen
  }

  private levels(source: number): number[] {
    const level = new Array<number>(this.nodeCount).fill(-1)
    level[source] = 0
    const queue = [source]
    for (let head = 0; head < queue.length; head++) {
      const node = queue[head] as number
      for (const edge of this.graph[node] ?? []) {
        if (edge.cap > 0 && level[edge.to] === -1) {
          level[edge.to] = (level[node] as number) + 1
          queue.push(edge.to)
        }
      }
    }
    return level
  }

  // Recursion depth is bounded by the number of tasks in the scheduling graphs (at most 60), because a shortest path
  // alternates between task and interval nodes.
  private push(node: number, sink: number, limit: number, level: number[], next: number[]): number {
    if (node === sink) return limit
    const edges = this.graph[node] ?? []
    for (; (next[node] as number) < edges.length; next[node] = (next[node] as number) + 1) {
      const edge = edges[next[node] as number] as Edge
      if (edge.cap <= 0 || level[edge.to] !== (level[node] as number) + 1) continue
      const pushed = this.push(edge.to, sink, Math.min(limit, edge.cap), level, next)
      if (pushed > 0) {
        edge.cap -= pushed
        const reverse = (this.graph[edge.to] as Edge[])[edge.rev] as Edge
        reverse.cap += pushed
        return pushed
      }
    }
    return 0
  }
}
