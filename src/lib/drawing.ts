// The one module that imports the drawing library. Sigma cannot be imported outside a browser, so GraphView loads this
// module when it is in one (docs/decisions/002-graph-stack.md).
import { layerBorder } from "@sigma/node-border";
import Sigma from "sigma";
import { generateEdgeProgram, generateNodeProgram } from "sigma/primitives";
import {
  Program,
  extremityArrow,
  layerFill,
  sdfCircle,
  sdfDiamond,
  sdfRectangle,
  sdfSquare,
  sdfTriangle,
} from "sigma/rendering";
import { Keys, nodeOf, putNode, type DrawnGraph } from "./graph.js";
import { drawn, listen, listenToDrags } from "./drawing-events.js";
import type { Drawing, DrawingEvents } from "./drawing-types.ts";
import { noWiderThanDots } from "./arrow-head.js";
import { followSize } from "./follow-size.js";
import { labelsLater } from "./label-programs.js";
import { labels, named } from "./labels.js";
import { CLOSEST, FURTHEST, keepSingles } from "./legible.js";
import {
  borderShare,
  depth,
  doubled,
  edgeDepth,
  ofEdge,
  ofNode,
} from "./state-fields.js";
import { clickable, marking } from "./marking.js";
import { coversOf } from "./covers.js";
import { DASHED, lining, withDashes } from "./dashes.js";
import { dressed } from "./dress.js";
import { striking } from "./struck.js";
import { OCTAGON } from "./octagon.js";
import { ONE, pathOne } from "./path-one.js";
import { pictures } from "./picture.js";
import { beginAll } from "./programs.js";
import { mapped } from "./mapped.js";
import { PADDING } from "./room.js";
import { view } from "./view.js";

// Those that every drawing begins with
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
    paths: [pathOne()],
    extremities: [noWiderThanDots(extremityArrow())],
  },
} as const;

type Singles = ReturnType<typeof keepSingles>;

const stylesWith = (size: Singles["size"], cursor: () => string) =>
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
      depth: edgeDepth,
      path: "one",
      ...ONE,
      ...DASHED,
      head: "arrow",
      cursor,
    },
  }) as const;

const primitivesFor = (isDashed: boolean): typeof PRIMITIVES => ({
  ...PRIMITIVES,
  edges: withDashes(PRIMITIVES.edges, isDashed),
});

export type { Drawing, DrawingEvents };

// Sigma, which has the programs that it needs begun with its context. In its own order: it numbers the shapes of nodes as it
// comes to them, and the programs of the edges have those numbers
function begun<Made>(
  { nodes, edges }: typeof PRIMITIVES,
  make: (Ahead: typeof Sigma) => Made,
): Made {
  let end = () => {};
  class Ahead extends Sigma {
    override createWebGLContext(
      ...asks: Parameters<Sigma["createWebGLContext"]>
    ) {
      const gl = super.createWebGLContext(...asks);
      end = beginAll(gl, (it) => {
        generateNodeProgram(it, null, this, nodes, true);
        generateEdgeProgram(it, null, this, edges, true, nodes);
      });
      return gl;
    }
  }
  try {
    return labelsLater(Program.prototype, () => make(Ahead as typeof Sigma));
  } finally {
    end();
  }
}

const newSigma = (
  graph: DrawnGraph,
  container: HTMLElement,
  share: (ratio?: number) => number,
  size: Singles["size"],
  cursor: () => string,
  primitives: typeof PRIMITIVES,
) =>
  begun(
    primitives,
    (Ahead) =>
      new Ahead(graph, container, {
        settings: {
          // A container that is hidden or not laid out yet has no size; an observer follows it
          allowInvalidContainer: true,
          // Sizes are pixels and do not depend on the layout's scale
          itemSizesReference: "screen",
          zoomToSizeRatioFunction: (ratio) => 1 / share(ratio),
          minNodeSize: 0,
          // Pointer decides what is a tap: sigma measures in the drawing, which may have moved under the finger
          tapMoveTolerance: Infinity,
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
        primitives,
        styles: stylesWith(size, cursor),
        customNodeState: {
          ...{ selected: false, spotlit: false },
          ...{ muted: false, pointed: false },
        },
        customEdgeState: { muted: false, selected: false, pointed: false },
      }),
  );
export type Drawn = ReturnType<typeof newSigma>;

const liningOf = (sigma: Drawn, isDashed: boolean) =>
  lining(
    sigma,
    PRIMITIVES.edges,
    (...how) => generateEdgeProgram(...how, true, PRIMITIVES.nodes),
    isDashed,
  );

// The library's drawing with the view over it, by which it draws things larger and smaller
function make(
  graph: DrawnGraph,
  container: HTMLElement,
  keys: Keys,
  written: () => Pick<ReturnType<typeof labels>, "ends" | "reach">,
  isDashed: boolean,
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
  const lines = clickable(() => sigma.refresh());
  const sigma = newSigma(
    graph,
    container,
    (ratio) => share(ratio),
    singles.size,
    lines.cursor,
    primitivesFor(isDashed),
  );
  const seen = view(
    sigma,
    keys,
    (...asked) => written().ends(...asked),
    (...asked) => written().reach(...asked),
  );
  share = seen.share;
  sigma.on("afterRender", () => singles.drawn());
  // Told of the styles before they are drawn: what they need of the drawing is there then
  const lined = striking(sigma, seen.share, liningOf(sigma, isDashed));
  return { sigma, singles, seen, lines, lined };
}

// The labels over the library's drawing, written after each time it draws
function write(
  sigma: Drawn,
  container: HTMLElement,
  { share, middle }: Pick<ReturnType<typeof view>, "share" | "middle">,
): ReturnType<typeof labels> {
  const written = labels(sigma.createCanvas("labels"), {
    element: container,
    sigma,
    share,
    middle,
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
): Pick<Drawing, "onDrawn" | "picture"> => {
  const taken = pictures(sigma, (places) => {
    // The glimpse has the labels chosen
    const back = [keep(), glimpse(places)];
    return () => back.forEach((put) => put());
  });
  return {
    onDrawn: (listener) => drawn(sigma)(taken.quiet(listener)),
    picture: (...asked) => forPicture(() => taken.take(...asked)),
  };
};

/** Draws into `container`, whose size it follows. `isDashed`: a line of what it shows first is dashed or dotted */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
  isDashed: boolean,
): Drawing {
  const keys = new Keys();
  const dress = dressed(container, keys, () => seen.share());
  // The labels are over the view and come after it
  const made = make(dress.graph(), container, keys, () => written, isDashed);
  const { sigma, singles, seen, lines, lined } = made;
  const nodeAt = (key: string) => nodeOf(dress.graph(), key);
  const { follow, leave, press, lift, pinch, measure, ...camera } = seen;
  const gestures = listen(sigma, events, nodeAt, { leave, press, lift, pinch });
  const showGraph = listenToDrags(sigma, events, nodeAt);
  const written = write(sigma, container, seen);
  const { marks, pointed } = marking(sigma, keys, nodeAt, singles, written);
  const pictured = picturing(sigma, seen, written);
  sigma.on("afterRender", dress.sight);
  const leaveSize = followSize(sigma, seen, dress, container, written);
  return {
    show(data, styles, places, movement, runOf) {
      const made = dress.make(data, lined(styles), places, runOf);
      measure(styles.size, made, movement.apart, movement.inPixels);
      written.moved(movement);
      showGraph(made);
      pointed.shown(!movement.arrived);
    },
    restyle(styles) {
      measure(styles.size);
      written.restyled(dress.again(lined(styles)));
    },
    ...marks,
    ...camera,
    ...mapped(sigma, keys, seen),
    ...pictured,
    ...named(written, lines.offered),
    place(places, arrived, still, runOf) {
      dress.place(places, runOf);
      written.arrive(arrived);
      pointed.moved(!arrived);
      follow(places, arrived, still);
    },
    put: (id, place) => putNode(dress.graph(), keys.of(id), place),
    setGestures: (...how) => gestures.choose(...how),
    destroy() {
      leaveSize();
      written.destroy();
      sigma.kill();
    },
  };
}
