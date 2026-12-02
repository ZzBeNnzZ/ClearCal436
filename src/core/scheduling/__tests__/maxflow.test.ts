import { FlowNetwork } from '../maxflow'

describe('FR-011 max-flow primitive (Dinic)', () => {
  it('finds the classic textbook maximum flow', () => {
    // CLRS figure 26.1: maximum flow is 23.
    const g = new FlowNetwork(6)
    for (const [a, b, c] of [[0, 1, 16], [0, 2, 13], [1, 3, 12], [2, 1, 4], [2, 4, 14], [3, 2, 9], [3, 5, 20], [4, 3, 7], [4, 5, 4]] as const) g.addEdge(a, b, c)
    expect(g.maxFlow(0, 5)).toBe(23)
  })

  it('returns 0 for a disconnected sink and for a zero-capacity edge', () => {
    const g = new FlowNetwork(3)
    g.addEdge(0, 1, 5)
    expect(g.maxFlow(0, 2)).toBe(0)
    const h = new FlowNetwork(2)
    h.addEdge(0, 1, 0)
    expect(h.maxFlow(0, 1)).toBe(0)
  })

  it('reports the flow on each edge and conserves flow', () => {
    const g = new FlowNetwork(4)
    const a = g.addEdge(0, 1, 10)
    const b = g.addEdge(1, 2, 4)
    const c = g.addEdge(1, 3, 3)
    const d = g.addEdge(2, 3, 100)
    expect(g.maxFlow(0, 3)).toBe(7)
    expect(g.flowOf(a)).toBe(7)
    expect(g.flowOf(b)).toBe(4)
    expect(g.flowOf(c)).toBe(3)
    expect(g.flowOf(d)).toBe(4)
  })

  it('handles large integer capacities exactly (milliseconds)', () => {
    const g = new FlowNetwork(3)
    g.addEdge(0, 1, 26 * 7 * 24 * 3_600_000)
    g.addEdge(1, 2, 12_345_678_901)
    expect(g.maxFlow(0, 2)).toBe(12_345_678_901)
  })

  it('computes the source side of a minimum cut after the flow', () => {
    // Two demands (6 and 6) share one capacity-8 resource: the cut separates the tasks and the resource from the sink.
    const g = new FlowNetwork(5)
    g.addEdge(0, 1, 6)
    g.addEdge(0, 2, 6)
    g.addEdge(1, 3, Number.MAX_SAFE_INTEGER / 4)
    g.addEdge(2, 3, Number.MAX_SAFE_INTEGER / 4)
    g.addEdge(3, 4, 8)
    expect(g.maxFlow(0, 4)).toBe(8)
    const side = g.sourceSide(0)
    expect(side[0] && side[1] && side[2] && side[3]).toBe(true)
    expect(side[4]).toBe(false)
  })

  it('is deterministic for identical construction order', () => {
    const build = () => {
      const g = new FlowNetwork(8)
      const edges: [number, number, number][] = [[0, 1, 5], [0, 2, 7], [1, 3, 4], [1, 4, 4], [2, 4, 6], [2, 5, 3], [3, 6, 5], [4, 6, 5], [5, 6, 3], [6, 7, 11]]
      const handles = edges.map(([a, b, c]) => g.addEdge(a, b, c))
      return { value: g.maxFlow(0, 7), flows: handles.map((h) => g.flowOf(h)), side: g.sourceSide(0) }
    }
    expect(build()).toEqual(build())
  })

  it('rejects negative capacities', () => {
    expect(() => new FlowNetwork(2).addEdge(0, 1, -1)).toThrow()
  })
})
