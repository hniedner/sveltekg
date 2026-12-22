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
import {
  Keys,
  keyOf,
  nodeOf,
  putNode,
  putNodes,
  restyle,
  toGraph,
  type DrawnGraph,
} from "./graph.js";
import type { Drawing, DrawingEvents } from "./drawing-types.ts";
import { labels } from "./labels.js";
import { CLOSEST, DOT, FURTHEST, keepSingles, radiusIn } from "./legible.js";
import { borderShare, depth, doubled, ofEdge, ofNode } from "./state-fields.js";
import type { Target } from "./pointer.ts";
import { OCTAGON } from "./octagon.js";
import { singlesOf } from "./states.js";
import { resolveStyles } from "./style.js";
import type { GraphNode } from "./types.ts";
import { view, type View } from "./view.js";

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
            mode: "relative",
          },
          { size: 0, color: "#00000000", fill: true },
        ],
      }),
    ],
  },
  edges: {
    // The size of a loop is an attribute of the edge, also of one of several
    paths: [pathLine(), pathCurved(), { ...pathLoop(), spread: undefined }],
    extremities: [extremityArrow()],
  },
} as const;

type Singles = ReturnType<typeof keepSingles>;

const stylesWith = (size: Singles["size"]) =>
  ({
    nodes: {
      x: { attribute: "x" },
      y: { attribute: "y" },
      shape: ofNode("shape"),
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
      path: { attribute: "path" },
      curvature: { attribute: "curvature" },
      parallelPath: "curved",
      selfLoopPath: "loop",
      head: "arrow",
    },
  }) as const;

// Loaded with the drawing: of no use without it
export { dragging } from "./drag.js";
export { Positions } from "./layout/positions.js";

export type { Drawing, DrawingEvents };

const newSigma = (
  graph: DrawnGraph,
  container: HTMLElement,
  share: (ratio?: number) => number,
  size: Singles["size"],
) =>
  new Sigma(graph, container, {
    settings: {
      // A container that is hidden or not laid out yet has no size; an observer follows it
      allowInvalidContainer: true,
      // Sizes are pixels and do not depend on the layout's scale
      itemSizesReference: "screen",
      zoomToSizeRatioFunction: (ratio) => 1 / share(ratio),
      minNodeSize: DOT,
      // Of which sigma draws half
      minEdgeThickness: 1,
      enableEdgeEvents: true,
      // Two fingers never move without turning, and labels that have room side by side have none when the graph is turned
      enableCameraRotation: false,
      // The package writes them itself (labels.ts)
      renderLabels: false,
      renderEdgeLabels: false,
      // For the wheel and fingers too
      minCameraRatio: CLOSEST,
      maxCameraRatio: FURTHEST,
      // Dragged nodes are moved in `put`
      getNodeDragPosition: () => ({ x: 0, y: 0 }),
      setNodeDragPosition: () => undefined,
    },
    primitives: PRIMITIVES,
    styles: stylesWith(size),
    customNodeState: { selected: false, spotlit: false, muted: false },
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
  { leave, release, pinch }: Pick<View, "leave" | "release" | "pinch">,
): void {
  // Not stopped: sigma leaves out some of the wheel's events and lets the zoom of an earlier one go on
  sigma.getMouseCaptor().on("wheel", leave);
  sigma.getTouchCaptor().on("touchmove", pinch);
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
  const onEdge = () => "edge" as const;
  const beside = () => "background" as const;
  sigma.on("clickNode", click(node));
  sigma.on("clickEdge", click(onEdge));
  sigma.on("clickStage", click(beside));
  sigma.on("doubleClickNode", double(node));
  sigma.on("doubleClickEdge", double(onEdge));
  sigma.on("doubleClickStage", double(beside));
  sigma.on("webglContextLost", () => events.onLost());
  sigma.on("webglContextRestored", () => events.onRestored());
}

const drawn =
  (sigma: Drawn): Drawing["onDrawn"] =>
  (listener) => {
    sigma.on("afterRender", listener);
    return () => void sigma.off("afterRender", listener);
  };

function listenForSingles(sigma: Drawn, singles: Singles): void {
  sigma.on("enterNode", ({ node }) => singles.hover(node));
  sigma.on("leaveNode", () => singles.hover());
  sigma.on("afterRender", () => singles.drawn());
}

// The library's drawing with the view over it, by which it draws things larger and smaller
function make(graph: DrawnGraph, container: HTMLElement, keys: Keys) {
  // Sigma asks for it when it is made, before there is a view
  let share: (ratio?: number) => number = () => 1;
  const singles = keepSingles(
    () => share(),
    (key) => sigma.getGraph().hasNode(key),
    (nodes) =>
      sigma.refresh({
        partialGraph: { nodes },
        skipIndexation: true,
        schedule: true,
      }),
  );
  const sigma = newSigma(
    graph,
    container,
    (ratio) => share(ratio),
    singles.size,
  );
  const seen = view(sigma, keys);
  share = seen.share;
  listenForSingles(sigma, singles);
  return { sigma, singles, seen };
}

// Marks nodes and edges with their states, by id and by the edges' order
const marker =
  (sigma: Drawn, keys: Keys, singles: Singles): Drawing["mark"] =>
  (nodes, edgeMuted) => {
    nodes.forEach((state, id) => sigma.setNodeState(keys.of(id), state));
    singles.mark(singlesOf(nodes).map((id) => keys.of(id)));
    edgeMuted.forEach((muted, index) =>
      sigma.setEdgeState(String(index), { muted }),
    );
  };

// The labels over the library's drawing, written after each time it draws
function write(
  sigma: Drawn,
  container: HTMLElement,
  share: () => number,
): ReturnType<typeof labels> {
  const written = labels(sigma.createCanvas("labels"), {
    element: container,
    sigma,
    share,
    closest: () => sigma.getSetting("minCameraRatio")!,
    redraw: () => sigma.scheduleRender(),
  });
  sigma.on("afterRender", () => written.draw());
  sigma.on("webglContextLost", () => written.clear());
  // While it is dragged the others keep their labels
  sigma.on("nodeDragEnd", () => {
    written.changed();
    sigma.scheduleRender();
  });
  return written;
}

// Sigma itself follows only the window. The sample tells of another font, for which there is no event
function followSize(sigma: Drawn, ...elements: HTMLElement[]): ResizeObserver {
  const observer = new ResizeObserver(() => sigma.resize().scheduleRefresh());
  elements.forEach((element) => observer.observe(element));
  return observer;
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const keys = new Keys();
  const empty = { nodes: [], edges: [] };
  let graph = toGraph(empty, resolveStyles(empty, {}), new Map());
  const { sigma, singles, seen } = make(graph, container, keys);
  const nodeAt = (key: string) => nodeOf(graph, key);
  const { follow, leave, release, pinch, measure, ...camera } = seen;
  listen(sigma, events, nodeAt, { leave, release, pinch });
  listenToDrags(sigma, events, nodeAt);
  const written = write(sigma, container, () => camera.share());
  const observer = followSize(sigma, container, written.sample);
  return {
    show(data, styles, places, movement) {
      graph = toGraph(data, styles, places, keys);
      measure(styles.size, graph);
      written.moved(movement);
      sigma.setGraph(graph);
    },
    restyle(styles) {
      measure(styles.size);
      written.restyled(restyle(graph, styles));
    },
    mark: marker(sigma, keys, singles),
    ...camera,
    radius: (id) => radiusIn(sigma, keys.of(id), camera.share()),
    onDrawn: drawn(sigma),
    place(places, arrived) {
      putNodes(graph, places);
      written.arrive(arrived);
      follow(places, arrived);
    },
    put(id, place) {
      putNode(graph, keys.of(id), place);
    },
    setDraggable(draggable) {
      sigma.setSetting("enableNodeDrag", draggable);
    },
    current: (id) => written.current(keyOf(keys, id)),
    destroy() {
      observer.disconnect();
      written.destroy();
      sigma.kill();
    },
  };
}
