/** A node of the graph. `type` selects its style and its legend entry; `data` is the application's own. */
export interface GraphNode {
  readonly id: string;
  readonly label: string;
  readonly type?: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

/** A directed edge between two nodes, named by their ids. `type` selects its style. */
export interface GraphEdge {
  readonly source: string;
  readonly target: string;
  readonly label?: string;
  readonly type?: string;
  readonly data?: Readonly<Record<string, unknown>>;
}

/** The component's own words. An application replaces any of them, for example to translate them. */
export interface GraphMessages {
  /** In place of a graph without nodes */
  readonly empty: string;
  /** In place of the drawing in a browser without WebGL2 */
  readonly unsupported: string;
  /** In place of a drawing that could not be loaded or started */
  readonly failed: string;
  /** Over a drawing the browser has taken away, as it does when a page holds too many; it may come back */
  readonly lost: string;
  /** The accessible name of the drawing; `label` is the graph's own */
  readonly drawing: (
    label: string,
    nodeCount: number,
    edgeCount: number,
  ) => string;
  /** The summary of the graph as text */
  readonly asText: (nodeCount: number, edgeCount: number) => string;
}
