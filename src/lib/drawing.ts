// The one module that imports the drawing library. Sigma cannot be imported outside a browser, so GraphView loads this
// module when it is in one (docs/decisions/002-graph-stack.md).
import { layerBorder } from "@sigma/node-border";
import Sigma from "sigma";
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
import type { SigmaEventPayload, SigmaNodeEventPayload } from "sigma/types";
import type { GraphData } from "./data.ts";
import {
  Keys,
  nodeOf,
  putNode,
  putNodes,
  restyle,
  toGraph,
  type DrawnGraph,
} from "./graph.js";
import type { Place, Places } from "./layout/place.ts";
import {
  depth,
  doubled,
  edgeLabel,
  nodeLabel,
  ofEdge,
  ofNode,
} from "./state-fields.js";
import type { Target } from "./pointer.ts";
import type { nodeStates } from "./states.ts";
import { resolveStyles, type Styles } from "./style.js";
import type { GraphNode } from "./types.ts";
import { CLOSEST, FURTHEST, view, type View } from "./view.js";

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

// Loaded with the drawing: of no use without it
export { dragging } from "./drag.js";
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
  /** Moves the view to a node that is drawn, at once or in a glide */
  jumpTo(id: string): void;
  glideTo(id: string): void;
  /** So many steps closer, or further when negative, about the middle of the view */
  zoom(steps: number, still: boolean): void;
  /** Moves the view by a share of itself; up and right are positive */
  pan(x: number, y: number, still: boolean): void;
  /** Brings a node that is drawn into view, away from its edges. Moves nothing where it already is */
  reveal(id: string, still: boolean): void;
  /** Where a node is drawn, in pixels from the top left corner; undefined when it is not */
  spot(id: string): Place | undefined;
  /** As `spot`, of all nodes that are drawn */
  spots(): Places;
  /** How large a node is drawn: its radius in pixels */
  radius(id: string): number;
  /** Calls `listener` after each time the graph is drawn, until what it returns is called */
  onDrawn(listener: () => void): () => void;
  /**
   * Moves the nodes that are drawn. The view goes with what it was last sent to, unless the user has moved it since; after
   * `stay` only once they have arrived
   */
  place(places: Places, arrived: boolean): void;
  /** The nodes will move by a change of the graph: the view stays, and goes with nothing it was sent to before */
  stay(): void;
  /** Puts a node elsewhere, if it is drawn */
  put(id: string, place: Place): void;
  setDraggable(draggable: boolean): void;
  destroy(): void;
}

export interface DrawingEvents {
  /** Without a node it is beside them */
  onPress(at: Place, node: GraphNode | undefined): void;
  onClick(target: Target, at: Place, event: MouseEvent | TouchEvent): void;
  /** `keep` stops the zoom that sigma does */
  onDouble(
    target: Target,
    at: Place,
    event: MouseEvent | TouchEvent,
    keep: () => void,
  ): void;
  /** A drag of a node, with the pointer among the places of the graph */
  /** Without a node it is gone from under the pointer, and `cancel` is to be called: sigma would ask for it */
  onDragStart(
    node: GraphNode | undefined,
    pointer: Place,
    cancel: () => void,
  ): void;
  /** Without a node when it is not drawn any more */
  onDrag(node: GraphNode | undefined, pointer: Place): void;
  /** The browser has taken the drawing's WebGL context away, as it does when a page holds too many */
  onLost(): void;
  onRestored(): void;
}

const newSigma = (graph: DrawnGraph, container: HTMLElement) =>
  new Sigma(graph, container, {
    settings: {
      // A container that is hidden or not laid out yet has no size; an observer follows it
      allowInvalidContainer: true,
      // Sizes are pixels and do not depend on the layout's scale
      itemSizesReference: "screen",
      enableEdgeEvents: true,
      renderEdgeLabels: true,
      // For the wheel and fingers too
      minCameraRatio: CLOSEST,
      maxCameraRatio: FURTHEST,
      // Dragged nodes are moved in `put`
      getNodeDragPosition: () => ({ x: 0, y: 0 }),
      setNodeDragPosition: () => undefined,
    },
    primitives: PRIMITIVES,
    styles: STYLES,
    customNodeState: { selected: false, muted: false },
    customEdgeState: { muted: false },
  });
type Drawn = ReturnType<typeof newSigma>;

type NodeAt = (key: string) => GraphNode | undefined;

function listenToDrags(
  sigma: Drawn,
  events: DrawingEvents,
  nodeAt: NodeAt,
): void {
  // Sigma would move a dragged node in the graph it was made with, not in the one it shows since (4.1.2). It is told to
  // leave the node alone (newSigma), and the node is moved by its id
  sigma.on("nodeDragStart", (payload) =>
    events.onDragStart(
      nodeAt(payload.node),
      sigma.viewportToGraph(payload.event),
      () => payload.preventSigmaDefault(),
    ),
  );
  sigma.on("nodeDrag", ({ node, event }) =>
    events.onDrag(nodeAt(node), sigma.viewportToGraph(event)),
  );
}

// Or the browser would take the focus away after a press has given it
const keepFocus = (container: HTMLElement) =>
  container.addEventListener("mousedown", (event) => event.preventDefault());

function listen(
  sigma: Drawn,
  events: DrawingEvents,
  nodeAt: NodeAt,
  { leave, release }: Pick<View, "leave" | "release">,
): void {
  // Not stopped: sigma leaves out some of the wheel's events and lets the zoom of an earlier one go on
  sigma.getMouseCaptor().on("wheel", leave);
  keepFocus(sigma.getContainer());
  const press = ({ event }: SigmaEventPayload, node?: GraphNode) => {
    release();
    events.onPress(event, node);
  };
  sigma.on("downNode", (payload) => press(payload, nodeAt(payload.node)));
  sigma.on("downEdge", (payload) => press(payload));
  sigma.on("downStage", (payload) => press(payload));
  const click =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onClick(target(payload), payload.event, payload.event.original);
  const double =
    <Payload extends SigmaEventPayload>(target: (payload: Payload) => Target) =>
    (payload: Payload) =>
      events.onDouble(
        target(payload),
        payload.event,
        payload.event.original,
        () => payload.preventSigmaDefault(),
      );
  const node = (payload: SigmaNodeEventPayload) => nodeAt(payload.node)!;
  sigma.on("clickNode", click(node));
  sigma.on(
    "clickEdge",
    click(() => "edge"),
  );
  sigma.on(
    "clickStage",
    click(() => "background"),
  );
  sigma.on("doubleClickNode", double(node));
  sigma.on(
    "doubleClickEdge",
    double(() => "edge"),
  );
  sigma.on(
    "doubleClickStage",
    double(() => "background"),
  );
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
}

const drawn =
  (sigma: Drawn): Drawing["onDrawn"] =>
  (listener) => {
    sigma.on("afterRender", listener);
    return () => void sigma.off("afterRender", listener);
  };

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const keys = new Keys();
  const empty = { nodes: [], edges: [] };
  let graph = toGraph(empty, resolveStyles(empty, {}), new Map());
  const sigma = newSigma(graph, container);
  const nodeAt = (key: string) => nodeOf(graph, key);
  const { follow, leave, release, ...camera } = view(sigma, keys);
  listen(sigma, events, nodeAt, { leave, release });
  listenToDrags(sigma, events, nodeAt);
  // Sigma itself follows only the window
  const observer = new ResizeObserver(() => sigma.resize().scheduleRefresh());
  observer.observe(container);
  return {
    show(data, styles, places) {
      graph = toGraph(data, styles, places, keys);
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
    ...camera,
    radius: (id) =>
      sigma.scaleSize(graph.getNodeAttribute(keys.of(id), "size")),
    onDrawn: drawn(sigma),
    place(places, arrived) {
      putNodes(graph, places);
      follow(places, arrived);
    },
    put(id, place) {
      putNode(graph, keys.of(id), place);
    },
    setDraggable(draggable) {
      sigma.setSetting("enableNodeDrag", draggable);
    },
    destroy() {
      observer.disconnect();
      sigma.kill();
    },
  };
}
