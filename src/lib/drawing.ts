// The one module that imports the drawing library. Sigma cannot be imported outside a browser, so GraphView loads this
// module when it is in one (docs/decisions/002-graph-stack.md).
import { layerBorder } from "@sigma/node-border";
import Sigma, { DEFAULT_CAMERA_STATE } from "sigma";
import {
  extremityArrow,
  layerFill,
  pathCurved,
  pathLine,
  pathLoop,
  sdfCircle,
  sdfDiamond,
  sdfRectangle,
  sdfSquare,
  sdfTriangle,
} from "sigma/rendering";
import type { GraphData } from "./data.ts";
import { restyle, toGraph } from "./graph.js";
import type { Places } from "./layout/place.ts";
import { resolveStyles, type Styles } from "./style.js";
import type { GraphNode } from "./types.ts";

// A regular octagon, flat side up. 0.92388 is the cosine of 22.5 degrees: its sides' distance from the centre for
// corners at `size`
const OCTAGON = {
  name: "octagon",
  glsl: `float sdf_octagon(vec2 uv, float size) {
    vec2 p = abs(uv);
    return max(max(p.x, p.y), (p.x + p.y) * 0.70710678) - size * 0.92387953;
  }`,
  inradiusFactor: 0.92387953,
};

const PRIMITIVES = {
  nodes: {
    shapes: [
      sdfCircle(),
      sdfSquare(),
      sdfDiamond(),
      sdfTriangle(),
      sdfRectangle({ aspectRatio: 1.5, cornerRadius: 0.2 }),
      OCTAGON,
    ],
    variables: {
      borderColor: { type: "color", default: "#000000" },
      borderWidth: { type: "number", default: 0 },
    },
    // The fill apart from the border: a border of no width would leave nothing drawn
    layers: [
      layerFill(),
      layerBorder({
        borders: [
          {
            size: { attribute: "borderWidth" },
            color: { attribute: "borderColor" },
            mode: "pixels",
          },
          { size: 0, color: "#00000000", fill: true },
        ],
      }),
    ],
  },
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
    labelColor: { attribute: "labelColor" },
    shape: { attribute: "shape" },
    color: { attribute: "color" },
    size: { attribute: "size" },
    borderColor: { attribute: "borderColor" },
    borderWidth: { attribute: "borderWidth" },
  },
  edges: {
    color: { attribute: "color" },
    size: { attribute: "size" },
    path: { attribute: "path" },
    curvature: { attribute: "curvature" },
    parallelPath: "curved",
    selfLoopPath: "loop",
    head: "arrow",
  },
} as const;

// Loaded with the drawing: the layout libraries are of no use without it
export { Positions } from "./layout/positions.js";

export interface Drawing {
  /** Replaces what is drawn; the view stays where it is */
  show(data: GraphData, styles: Styles, places: Places): void;
  /** Other styles for what is drawn, which stays where it is */
  restyle(styles: Styles): void;
  /** Shows the whole graph */
  fit(): void;
  destroy(): void;
}

export interface DrawingEvents {
  onnodeclick(node: GraphNode): void;
  /** The browser has taken the drawing's WebGL context away, as it does when a page holds too many */
  onLost(): void;
  onRestored(): void;
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const empty = { nodes: [], edges: [] };
  let graph = toGraph(empty, resolveStyles(empty, {}), new Map());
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
    events.onnodeclick(graph.getNodeAttribute(node, "node")),
  );
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
  // Sigma itself follows only the window
  const observer = new ResizeObserver(() => sigma.resize().scheduleRefresh());
  observer.observe(container);

  return {
    show(data, styles, places) {
      graph = toGraph(data, styles, places);
      sigma.setGraph(graph);
    },
    restyle(styles) {
      restyle(graph, styles);
    },
    fit() {
      // Sigma scales the graph to its box. The box is held until the next fit, so a node that is added beyond it moves
      // no other on the screen
      sigma.setCustomBBox(null).refresh();
      sigma.setCustomBBox(sigma.getBBox());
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
