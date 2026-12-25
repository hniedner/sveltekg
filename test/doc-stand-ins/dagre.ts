// A STAND-IN for @dagrejs/dagre, which this package does not depend on: only what the guide's layout calls, typed as
// dagre's wiki and graphlib's API reference say. Its own layout is far simpler: the sources of edges go in the upper
// row and every other node in the row below, `y` downwards as dagre's is.
interface Size {
  width: number;
  height: number;
}
type Laid = Size & { x: number; y: number };

export class Graph {
  readonly #nodes = new Map<string, Laid>();
  /** Each edge as it was set, with its name, which keeps the edges of a multigraph apart */
  readonly edges = new Map<string, readonly [string, string]>();
  readonly multigraph: boolean;
  label: object = {};
  edgeLabel: () => object = () => ({});
  constructor(options: { multigraph?: boolean } = {}) {
    this.multigraph = options.multigraph ?? false;
  }
  setGraph(label: object): this {
    this.label = label;
    return this;
  }
  setDefaultEdgeLabel(label: () => object): this {
    this.edgeLabel = label;
    return this;
  }
  setNode(id: string, size: Size): this {
    this.#nodes.set(id, { ...size, x: 0, y: 0 });
    return this;
  }
  setEdge(v: string, w: string, _label?: object, name?: string): this {
    this.edges.set(this.multigraph ? `${v} ${w} ${name}` : `${v} ${w}`, [v, w]);
    return this;
  }
  node(id: string): Laid {
    const node = this.#nodes.get(id);
    if (!node) throw new Error(`no node ${id}`);
    return node;
  }
  ids(): string[] {
    return [...this.#nodes.keys()];
  }
}

export default {
  graphlib: { Graph },
  layout(graph: Graph): void {
    const sources = new Set([...graph.edges.values()].map(([v]) => v));
    graph.ids().forEach((id, at) => {
      const node = graph.node(id);
      node.x = 200 * at;
      node.y = sources.has(id) ? 0 : 100;
    });
  },
};
