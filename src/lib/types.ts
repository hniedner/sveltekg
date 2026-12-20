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
