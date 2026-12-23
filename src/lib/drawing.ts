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
import { Keys, keyOf, nodeOf, putNode, type DrawnGraph } from "./graph.js";
import { drawn, listen, listenToDrags } from "./drawing-events.js";
import type { Drawing, DrawingEvents } from "./drawing-types.ts";
import { labels } from "./labels.js";
import { CLOSEST, FURTHEST, keepSingles, radiusIn } from "./legible.js";
import { borderShare, depth, doubled, ofEdge, ofNode } from "./state-fields.js";
import { OCTAGON } from "./octagon.js";
import type { Place } from "./layout/place.ts";
import type { Dot } from "./minimap.ts";
import type { Ends } from "./measure.ts";
import { coversOf } from "./covers.js";
import { dressed } from "./dress.js";
import { pathRanks, RANKS } from "./path-ranks.js";
import { pathRound, ROUND } from "./path-round.js";
import { pictures } from "./picture.js";
import { middleOf, PADDING } from "./room.js";
import { singlesOf } from "./states.js";
import { view } from "./view.js";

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
    // The size of a loop and the bend of a curve are attributes of the edge, also of one of several
    paths: [
      pathLine(),
      { ...pathCurved(), spread: undefined },
      pathRanks(),
      pathRound(),
      { ...pathLoop(), spread: undefined },
    ],
    extremities: [extremityArrow()],
  },
} as const;

// For how long the size stays before the graph is fitted into it, in milliseconds
const CALM = 150;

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
      ...RANKS,
      ...ROUND,
      selfLoopPath: "loop",
      head: "arrow",
    },
  }) as const;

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
      minNodeSize: 0,
      stagePadding: PADDING,
      // Of which sigma draws half
      minEdgeThickness: 1,
      enableEdgeEvents: true,
      // Two fingers never move without turning, and labels that have room side by side have none when the graph is turned
      enableCameraRotation: false,
      // With the secondary button, which would also keep the browser's menu away
      enableCameraMouseRotation: false,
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
export type Drawn = ReturnType<typeof newSigma>;

function listenForSingles(sigma: Drawn, singles: Singles): void {
  sigma.on("enterNode", ({ node }) => singles.hover(node));
  sigma.on("leaveNode", () => singles.hover());
  sigma.on("afterRender", () => singles.drawn());
}

// The library's drawing with the view over it, by which it draws things larger and smaller
function make(
  graph: DrawnGraph,
  container: HTMLElement,
  keys: Keys,
  ends: Ends,
) {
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
  const seen = view(sigma, keys, ends);
  share = seen.share;
  listenForSingles(sigma, singles);
  return { sigma, singles, seen };
}

const colorOf = ofNode("color");
const dotsOf = (sigma: Drawn): Dot[] =>
  sigma.getGraph().mapNodes((key, node) => ({
    x: node.x,
    y: node.y,
    color: colorOf(node, sigma.getNodeState(key)),
  }));

function cornersOf(sigma: Drawn): [Place, Place] {
  const { width: x, height: y } = sigma.getDimensions();
  return [
    sigma.viewportToGraph({ x: 0, y: 0 }),
    sigma.viewportToGraph({ x, y }),
  ];
}

// Marks nodes and edges with their states, by id and by the edges' order
const marker =
  (sigma: Drawn, keys: Keys, singles: Singles): Drawing["mark"] =>
  (nodes, edgeMuted) => {
    nodes.forEach((state, id) => sigma.setNodeState(keys.of(id), state));
    singles.mark(singlesOf(nodes).map((id) => keys.of(id)));
    // An edge that is there several times is drawn once
    sigma
      .getGraph()
      .forEachEdge((key) =>
        sigma.setEdgeState(key, { muted: edgeMuted[Number(key)] }),
      );
  };

// The labels over the library's drawing, written after each time it draws
function write(
  sigma: Drawn,
  container: HTMLElement,
  { share }: Pick<ReturnType<typeof view>, "share">,
): ReturnType<typeof labels> {
  const written = labels(sigma.createCanvas("labels"), {
    element: container,
    sigma,
    share,
    middle: () => middleOf(sigma.getCustomBBox()),
    covers: () => coversOf(container),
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

// Its pictures, for which the view and the labels are put back as they were
const picturing = (
  sigma: Drawn,
  { glimpse }: Pick<ReturnType<typeof view>, "glimpse">,
  { keep, forPicture }: ReturnType<typeof labels>,
) => {
  const taken = pictures(sigma, (places) => {
    // The glimpse has the labels chosen
    const back = [keep(), glimpse(places)];
    return () => back.forEach((put) => put());
  });
  return {
    quiet: taken.quiet,
    take: (...asked: Parameters<typeof taken.take>) =>
      forPicture(() => taken.take(...asked)),
  };
};

// Sigma itself follows only the window. The sample tells of another font, for which there is no event
function followSize(
  sigma: Drawn,
  { resized }: Pick<ReturnType<typeof view>, "resized">,
  ...elements: HTMLElement[]
): () => void {
  let calm: ReturnType<typeof setTimeout> | undefined;
  const observer = new ResizeObserver(() => {
    sigma.resize().scheduleRefresh();
    // Room for labels takes longer than a frame in a large graph, and a window has another size in each
    clearTimeout(calm);
    calm = setTimeout(resized, CALM);
  });
  elements.forEach((element) => observer.observe(element));
  return () => {
    observer.disconnect();
    clearTimeout(calm);
  };
}

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const keys = new Keys();
  const dress = dressed(container, keys, () => seen.share());
  const { graph } = dress;
  // The labels are over the view and come after it
  const ends: Ends = (whole, isAgain) => written.ends(whole, isAgain);
  const { sigma, singles, seen } = make(graph(), container, keys, ends);
  const nodeAt = (key: string) => nodeOf(graph(), key);
  const { follow, leave, release, pinch, measure, ...camera } = seen;
  listen(sigma, events, nodeAt, { leave, release, pinch });
  listenToDrags(sigma, events, nodeAt);
  const written = write(sigma, container, seen);
  const { quiet, take } = picturing(sigma, seen, written);
  sigma.on("afterRender", dress.sight);
  const leaveSize = followSize(sigma, seen, container, written.sample);
  return {
    show(data, styles, places, movement, runOf) {
      const made = dress.make(data, styles, places, runOf);
      measure(styles.size, made, movement.apart, movement.inPixels);
      written.moved(movement);
      sigma.setGraph(made);
    },
    restyle(styles) {
      measure(styles.size);
      written.restyled(dress.again(styles));
    },
    mark: marker(sigma, keys, singles),
    ...camera,
    radius: (id) => radiusIn(sigma, keys.of(id), camera.share()),
    dots: () => dotsOf(sigma),
    corners: () => cornersOf(sigma),
    onDrawn: (listener) => drawn(sigma)(quiet(listener)),
    picture: take,
    place(places, arrived, still, runOf) {
      dress.place(places, runOf);
      written.arrive(arrived);
      follow(places, arrived, still);
    },
    put: (id, place) => putNode(graph(), keys.of(id), place),
    setDraggable: (is) => void sigma.setSetting("enableNodeDrag", is),
    current: (id) => written.current(keyOf(keys, id)),
    destroy() {
      leaveSize();
      written.destroy();
      sigma.kill();
    },
  };
}
