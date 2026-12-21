// The one module that imports the drawing library. Sigma cannot be imported outside a browser, so GraphView loads this
// module when it is in one (docs/decisions/002-graph-stack.md).
import Sigma, { DEFAULT_CAMERA_STATE } from "sigma";
import {
  extremityArrow,
  pathCurved,
  pathLine,
  pathLoop,
} from "sigma/rendering";
import type { GraphData } from "./data.ts";
import { toGraph } from "./graph.js";
import type { GraphNode } from "./types.ts";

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
  /** Replaces what is drawn; the view stays where it is */
  show(data: GraphData): void;
  /** Shows the whole graph */
  fit(): void;
  destroy(): void;
}

export interface DrawingEvents {
  onNodeClick(node: GraphNode): void;
  /** The browser has taken the drawing's WebGL context away, as it does when a page holds too many */
  onLost(): void;
  onRestored(): void;
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  let graph = toGraph({ nodes: [], edges: [] });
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
    events.onNodeClick(graph.getNodeAttribute(node, "node")),
  );
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
  // Sigma itself follows only the window
  const observer = new ResizeObserver(() => sigma.resize().scheduleRefresh());
  observer.observe(container);

  return {
    show(data) {
      graph = toGraph(data);
      sigma.setGraph(graph);
    },
    fit() {
      const camera = sigma.getCamera();
      // A view still gliding after a drag would move on from here
      camera.cancelAnimation();
      camera.setState(DEFAULT_CAMERA_STATE);
    },
    destroy() {
      observer.disconnect();
      sigma.kill();
    },
  };
}
