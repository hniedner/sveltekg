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
import type { CameraState } from "sigma/types";
import type { GraphData } from "./data.ts";
import { restyle, toGraph, type DrawnGraph, type DrawnNode } from "./graph.js";
import { boxOf, type Place, type Places } from "./layout/place.js";
import {
  depth,
  doubled,
  edgeLabel,
  nodeLabel,
  ofEdge,
  ofNode,
} from "./state-fields.js";
import type { nodeStates } from "./states.ts";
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
    labelVisibility: nodeLabel,
    shape: ofNode("shape"),
    color: ofNode("color"),
    size: ofNode("size"),
    borderColor: ofNode("borderColor"),
    borderWidth: doubled(ofNode("borderWidth")),
    depth,
    cursor: "pointer",
  },
  edges: {
    label: { attribute: "label" },
    labelColor: { attribute: "labelColor" },
    labelVisibility: edgeLabel,
    color: ofEdge("color"),
    size: doubled(ofEdge("width")),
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
  /** Marks what is selected and what is muted, by node id and by the edges' order */
  mark(
    nodes: ReturnType<typeof nodeStates>,
    edgeMuted: readonly boolean[],
  ): void;
  /** Shows the whole of these places, at once */
  fit(places: Places): void;
  /** Moves the view to the node at this place in the data, at once or in a glide */
  jumpTo(index: number): void;
  glideTo(index: number): void;
  setDraggable(draggable: boolean): void;
  destroy(): void;
}

export interface DrawingEvents {
  onnodeclick(node: GraphNode, event: MouseEvent | TouchEvent): void;
  /** `keep` stops the zoom that the drawing library does on a double click */
  onnodedblclick(node: GraphNode, keep: () => void): void;
  onbackgroundclick(): void;
  /** A node was dragged to a place */
  onMove(node: GraphNode, place: Place): void;
  /** The browser has taken the drawing's WebGL context away, as it does when a page holds too many */
  onLost(): void;
  onRestored(): void;
}

// Close enough to tell a node from its neighbours, unless the view is closer already
const NEAR = 0.5;
const GLIDE = { duration: 500 };

const newSigma = (graph: DrawnGraph, container: HTMLElement) =>
  new Sigma(graph, container, {
    settings: {
      // A container that is hidden or not laid out yet has no size; an observer follows it
      allowInvalidContainer: true,
      // Sizes are pixels and do not depend on the layout's scale
      itemSizesReference: "screen",
      enableEdgeEvents: true,
      renderEdgeLabels: true,
      // Left to `listenToDrags`
      getNodeDragPosition: () => ({ x: 0, y: 0 }),
      setNodeDragPosition: () => undefined,
    },
    primitives: PRIMITIVES,
    styles: STYLES,
    customNodeState: { selected: false, muted: false },
    customEdgeState: { muted: false },
  });
type Drawn = ReturnType<typeof newSigma>;

// Sigma moves a dragged node in the graph it was made with, not in the one it shows since (4.1.2), so this moves it. The
// graph at the start of the drag is held on to: after a change of the data its key may be another node's
function listenToDrags(
  sigma: Drawn,
  events: DrawingEvents,
  shown: () => DrawnGraph,
): void {
  let graph = shown();
  let offset = { x: 0, y: 0 };
  sigma.on("nodeDragStart", ({ node, event }) => {
    graph = shown();
    const { x, y } = graph.getNodeAttributes(node);
    const from = sigma.viewportToGraph(event);
    offset = { x: x - from.x, y: y - from.y };
  });
  sigma.on("nodeDrag", ({ node, event }) => {
    const { x, y } = sigma.viewportToGraph(event);
    graph.mergeNodeAttributes(node, { x: x + offset.x, y: y + offset.y });
  });
  sigma.on("nodeDragEnd", ({ node }) => {
    const { node: moved, x, y } = graph.getNodeAttributes(node);
    events.onMove(moved, { x, y });
  });
}

function listen(
  sigma: Drawn,
  events: DrawingEvents,
  drawn: (key: string) => DrawnNode,
): void {
  sigma.on("clickNode", ({ node, event }) =>
    events.onnodeclick(drawn(node).node, event.original),
  );
  // Sigma reports the second click of a double click as the double click alone
  sigma.on("doubleClickNode", (payload) => {
    const { node } = drawn(payload.node);
    events.onnodeclick(node, payload.event.original);
    events.onnodedblclick(node, () => payload.preventSigmaDefault());
  });
  sigma.on("clickStage", () => events.onbackgroundclick());
  sigma.on("doubleClickStage", () => events.onbackgroundclick());
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
}

// The camera's part of a drawing
function view(sigma: Drawn): Pick<Drawing, "fit" | "jumpTo" | "glideTo"> {
  const camera = sigma.getCamera();
  const near = (index: number) => ({
    ...sigma.graphToFramedGraph(
      sigma.getGraph().getNodeAttributes(String(index)),
    ),
    ratio: Math.min(camera.ratio, NEAR),
  });
  // A view still gliding after a drag would move on from here
  const jump = (to: Partial<CameraState>) => {
    camera.cancelAnimation();
    camera.setState(to);
  };
  return {
    fit(places) {
      // Sigma scales the graph to its box. The box is held until the next fit, so a node that is added beyond it, or
      // hidden, moves no other on the screen
      sigma.setCustomBBox(boxOf(places)).refresh();
      jump(DEFAULT_CAMERA_STATE);
    },
    jumpTo(index) {
      jump(near(index));
    },
    glideTo(index) {
      void camera.animate(near(index), GLIDE);
    },
  };
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const empty = { nodes: [], edges: [] };
  let graph = toGraph(empty, resolveStyles(empty, {}), new Map());
  const sigma = newSigma(graph, container);
  listen(sigma, events, (key) => graph.getNodeAttributes(key));
  listenToDrags(sigma, events, () => graph);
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
    mark(nodes, edgeMuted) {
      graph.forEachNode((key, { node }) =>
        sigma.setNodeState(key, nodes.get(node.id)!),
      );
      edgeMuted.forEach((muted, index) =>
        sigma.setEdgeState(String(index), { muted }),
      );
    },
    ...view(sigma),
    setDraggable(draggable) {
      sigma.setSetting("enableNodeDrag", draggable);
    },
    destroy() {
      observer.disconnect();
      sigma.kill();
    },
  };
}
