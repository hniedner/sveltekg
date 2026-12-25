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
import { labelsLater } from "./label-programs.js";
import { labels } from "./labels.js";
import { CLOSEST, FURTHEST, keepSingles } from "./legible.js";
import {
  borderShare,
  depth,
  doubled,
  edgeDepth,
  ofEdge,
  ofNode,
} from "./state-fields.js";
import { marking } from "./marking.js";
import { OCTAGON } from "./octagon.js";
import { coversOf } from "./covers.js";
import { dressed } from "./dress.js";
import { ONE, pathOne } from "./path-one.js";
import { pictures } from "./picture.js";
import { beginAll } from "./programs.js";
import { mapped } from "./mapped.js";
import { middleOf, PADDING } from "./room.js";
import { hearRatio, hearSizes } from "./sizing.js";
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
    paths: [pathOne()],
    extremities: [noWiderThanDots(extremityArrow())],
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
      depth: edgeDepth,
      path: "one",
      ...ONE,
      head: "arrow",
    },
  }) as const;

export type { Drawing, DrawingEvents };

// Sigma, which has the programs that it needs begun with its context. In its own order: it numbers the shapes of nodes as it
// comes to them, and the programs of the edges have those numbers
function begun<Made>(make: (Ahead: typeof Sigma) => Made): Made {
  let end = () => {};
  const { nodes, edges } = PRIMITIVES;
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
) =>
  begun(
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
        primitives: PRIMITIVES,
        styles: stylesWith(size),
        customNodeState: {
          ...{ selected: false, spotlit: false },
          ...{ muted: false, pointed: false },
        },
        customEdgeState: { muted: false },
      }),
  );
export type Drawn = ReturnType<typeof newSigma>;

// The library's drawing with the view over it, by which it draws things larger and smaller
function make(
  graph: DrawnGraph,
  container: HTMLElement,
  keys: Keys,
  written: () => Pick<ReturnType<typeof labels>, "ends" | "reach">,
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
  const seen = view(
    sigma,
    keys,
    (...asked) => written().ends(...asked),
    (...asked) => written().reach(...asked),
  );
  share = seen.share;
  sigma.on("afterRender", () => singles.drawn());
  return { sigma, singles, seen };
}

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

const named = (
  written: ReturnType<typeof labels>,
): Pick<Drawing, "ruler" | "setLabels"> => ({
  ruler: () => written.ruler(),
  setLabels: (way) => written.setLabels(way),
});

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

// Sigma itself follows only the window. The sample tells of another font, for which there is no event. Another size empties
// sigma's canvases and stretches the one of the labels, so all is drawn at once, before the browser shows that; first the
// edges have the width for this size. Room for labels takes longer than a frame in a large graph, and a window has another
// size in each
const followSize = (
  sigma: Drawn,
  { resized }: Pick<ReturnType<typeof view>, "resized">,
  { sight }: Pick<ReturnType<typeof dressed>, "sight">,
  ...elements: Parameters<typeof hearSizes>[0]
) => {
  const each = () => {
    // By itself it leaves the canvases as they are where only the pixels of the screen have changed (4.1.2)
    sigma.resize(true);
    sight();
    sigma.refresh();
  };
  const ends = [hearSizes(elements, { each, calm: resized }), hearRatio(each)];
  return () => ends.forEach((end) => end());
};

/** Draws into `container`, whose size it follows. */
export function createDrawing(
  container: HTMLElement,
  events: DrawingEvents,
): Drawing {
  const keys = new Keys();
  const dress = dressed(container, keys, () => seen.share());
  const { graph } = dress;
  // The labels are over the view and come after it
  const made = make(graph(), container, keys, () => written);
  const { sigma, singles, seen } = made;
  const nodeAt = (key: string) => nodeOf(graph(), key);
  const { follow, leave, press, lift, pinch, measure, ...camera } = seen;
  const gestures = listen(sigma, events, nodeAt, { leave, press, lift, pinch });
  const showGraph = listenToDrags(sigma, events, nodeAt);
  const written = write(sigma, container, seen);
  const { marks, pointed } = marking(sigma, keys, nodeAt, singles, written);
  const pictured = picturing(sigma, seen, written);
  sigma.on("afterRender", dress.sight);
  const leaveSize = followSize(sigma, seen, dress, container, written.sample);
  return {
    show(data, styles, places, movement, runOf) {
      const made = dress.make(data, styles, places, runOf);
      measure(styles.size, made, movement.apart, movement.inPixels);
      written.moved(movement);
      showGraph(made);
      pointed.shown(!movement.arrived);
    },
    restyle(styles) {
      measure(styles.size);
      written.restyled(dress.again(styles));
    },
    ...marks,
    ...camera,
    ...mapped(sigma, keys, seen),
    ...pictured,
    ...named(written),
    place(places, arrived, still, runOf) {
      dress.place(places, runOf);
      written.arrive(arrived);
      pointed.moved(!arrived);
      follow(places, arrived, still);
    },
    put: (id, place) => putNode(graph(), keys.of(id), place),
    setGestures: (...how) => gestures.choose(...how),
    destroy() {
      leaveSize();
      written.destroy();
      sigma.kill();
    },
  };
}
