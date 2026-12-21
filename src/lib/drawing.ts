// The one module that imports the drawing library. Sigma cannot be imported outside a browser, so GraphView loads this
// module when it is in one (docs/decisions/002-graph-stack.md).
import Sigma from "sigma";
import {
  extremityArrow,
  pathCurved,
  pathLine,
  pathLoop,
} from "sigma/rendering";
import { toGraph } from "./graph.js";
import type { GraphEdge, GraphNode } from "./types.ts";

const PRIMITIVES = {
  edges: {
    paths: [pathLine(), pathCurved(), pathLoop()],
    extremities: [extremityArrow()],
  },
} as const;

const STYLES = {
  nodes: {
    x: { attribute: "x" },
    y: { attribute: "y" },
    label: { attribute: "label" },
    labelColor: "#1f2937",
    color: "#2563eb",
    size: 10,
  },
  edges: {
    color: "#6b7280",
    size: 2,
    path: "line",
    parallelPath: "curved",
    selfLoopPath: "loop",
    head: "arrow",
  },
} as const;

export interface Drawing {
  /** Replaces what is drawn */
  show(nodes: readonly GraphNode[], edges: readonly GraphEdge[]): void;
  destroy(): void;
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  onNodeClick: (node: GraphNode) => void,
): Drawing {
  let graph = toGraph([], []);
  const sigma = new Sigma(graph, container, {
    settings: {
      // A container that is hidden or not laid out yet has no size; the observer below follows it
      allowInvalidContainer: true,
      // Sizes are pixels and do not depend on the layout's scale
      itemSizesReference: "screen",
    },
    primitives: PRIMITIVES,
    styles: STYLES,
  });
  sigma.on("clickNode", ({ node }) =>
    onNodeClick(graph.getNodeAttribute(node, "node")),
  );
  // Sigma itself follows only the window
  const observer = new ResizeObserver(() => sigma.resize().scheduleRefresh());
  observer.observe(container);

  return {
    show(nodes, edges) {
      graph = toGraph(nodes, edges);
      sigma.setGraph(graph);
    },
    destroy() {
      observer.disconnect();
      sigma.kill();
    },
  };
}
