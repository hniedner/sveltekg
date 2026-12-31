// How the drawing library is to draw each node and edge of the graph.
import { DASHED } from "./dashes.js";
import type { DrawnNode } from "./graph.ts";
import type { keepSingles } from "./legible.ts";
import { ONE } from "./path-one.js";
import {
  borderShare,
  depth,
  doubled,
  edgeDepth,
  ofEdge,
  ofNode,
  type NodeState,
} from "./state-fields.js";

export type Singles = ReturnType<typeof keepSingles>;

/** What the drawing library is told of how each node and edge looks */
export const stylesWith = (size: Singles["size"], cursor: () => string) =>
  ({
    nodes: {
      x: { attribute: "x" },
      y: { attribute: "y" },
      shape: (node: DrawnNode, state: NodeState) =>
        node.box ? "box" : ofNode("shape")(node, state),
      boxRatio: { attribute: "boxRatio" },
      boxCorner: { attribute: "boxCorner" },
      color: ofNode("color"),
      size,
      borderColor: ofNode("borderColor"),
      borderWidth: borderShare,
      depth,
      cursor: "pointer",
    },
    edges: {
      color: ofEdge("color"),
      size: doubled(ofEdge("width")),
      depth: edgeDepth,
      path: "one",
      ...ONE,
      ...DASHED,
      head: "arrow",
      cursor,
    },
  }) as const;
