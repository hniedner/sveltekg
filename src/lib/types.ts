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

export type NodeShape =
  | "circle"
  | "square"
  | "diamond"
  | "triangle"
  | "octagon"
  /** Wider than high, with rounded corners */
  | "rectangle";

/**
 * How a node is drawn. A colour is `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `rgb()` or `rgba()` with commas: the
 * drawing is no HTML, so CSS variables, names and other functions mean nothing to it.
 */
export interface NodeStyle {
  readonly shape: NodeShape;
  readonly color: string;
  /** The radius in pixels */
  readonly size: number;
  readonly borderColor: string;
  /** In pixels, inside the shape; 0 is no border */
  readonly borderWidth: number;
}

/** How an edge is drawn. Its colour is written as a node's. */
export interface EdgeStyle {
  readonly color: string;
  /** In pixels */
  readonly width: number;
  /** Parallel edges are always curved apart */
  readonly curved: boolean;
}

/**
 * The look of a graph. A type's style goes over the one for all, field by field. Another look, for a dark page say, is
 * another object.
 */
export interface GraphStyle {
  readonly node?: Partial<NodeStyle>;
  /** By the `type` of a node */
  readonly nodeTypes?: Readonly<Record<string, Partial<NodeStyle>>>;
  readonly edge?: Partial<EdgeStyle>;
  /** By the `type` of an edge */
  readonly edgeTypes?: Readonly<Record<string, Partial<EdgeStyle>>>;
  readonly labelColor?: string;
}

/** Something in the application's data or styles that is not drawn as given */
export type DataIssue =
  /** Its id is taken: the first node with an id is drawn */
  | { readonly kind: "duplicate-node"; readonly node: GraphNode }
  /** One of its nodes is not in the data, as in a part of a larger graph */
  | { readonly kind: "dangling-edge"; readonly edge: GraphEdge }
  /** The next lower style's colour is used */
  | {
      readonly kind: "unreadable-color";
      readonly value: string;
      /** What it was given for: the node or edge of a callback's answer, else the graph's style */
      readonly of: GraphNode | GraphEdge | GraphStyle;
    };
