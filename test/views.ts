// Views of a graph through a fake camera, without the drawing library
import { Keys, putNodes, toGraph } from "../src/lib/graph.ts";
import type { Ends } from "../src/lib/measure.ts";
import { resolveStyles } from "../src/lib/style.ts";
import { view } from "../src/lib/view.ts";

const data = { nodes: [{ id: "a", label: "" }], edges: [] };
export const start = new Map([["a", { x: 1, y: 2 }]]);
export const later = new Map([["a", { x: 5, y: 6 }]]);

// For the fakes of the tests that move no view across the screen
const SCREEN = {
  getDimensions: () => ({ width: 800, height: 400 }),
  viewportToFramedGraph: ({ x, y }: { x: number; y: number }) => ({ x, y }),
  framedGraphToViewport: ({ x, y }: { x: number; y: number }) => ({ x, y }),
  getCustomBBox: () => null,
  setSetting: () => undefined,
};

export function viewed(ratio = 1, ends?: Ends) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  const heard: string[] = [];
  const boxes: unknown[] = [];
  let size = SCREEN.getDimensions();
  const seen: Parameters<typeof view>[0] = {
    ...SCREEN,
    getDimensions: () => size,
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }) => ({ x, y }),
    setCustomBBox: (box) => {
      heard.push(`box from ${box?.x[0]}`);
      boxes.push(box);
    },
    refresh: () => undefined,
    getCamera: () => ({
      ratio,
      getState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
      getPreviousState: () => ({ x: 0.4, y: 0.4, angle: 0, ratio }),
      isAnimating: () => false,
      cancelAnimation: () => heard.push("stop"),
      setState: (to) => heard.push(`jump to ${to.x} at ${to.ratio}`),
      animate: (to) => heard.push(`glide to ${to.x} at ${to.ratio}`),
    }),
  };
  const sent = view(seen, keys, ends);
  const it: typeof sent = {
    ...sent,
    // The drawing puts its nodes there first
    follow(places, ...how) {
      putNodes(graph, places);
      sent.follow(places, ...how);
    },
  };
  /** What was heard since the last look */
  const since = () => heard.splice(0);
  const hide = () => graph.dropNode(keys.of("a"));
  /** The window has another size */
  const resize = (width: number, height: number) => (size = { width, height });
  return { it, boxes, since, hide, resize };
}

// A camera that keeps a state, as sigma's does: a glide runs until the test moves it on, and only cancelAnimation
// stops it. It tells where a view ends up, not how it was asked to get there.
function moving(x: number, y: number, ratio: number) {
  let state = { x, y, angle: 0, ratio };
  let target: typeof state | undefined;
  const camera = {
    get x() {
      return state.x;
    },
    get y() {
      return state.y;
    },
    get ratio() {
      return state.ratio;
    },
    getState: () => ({ ...state }),
    getPreviousState: () => ({ ...state }),
    isAnimating: () => target !== undefined,
    setState: (to: Partial<typeof state>) => {
      state = { ...state, ...to };
    },
    animate: (to: Partial<typeof state>) => {
      target = { ...state, ...to };
    },
    cancelAnimation: () => {
      target = undefined;
    },
  };
  return {
    camera,
    now: () => state,
    gliding: camera.isAnimating,
    /** The glide gets half way */
    half: () => {
      const to = target!;
      state = { ...state, ratio: (state.ratio + to.ratio) / 2 };
    },
    /** The glide, if there still is one, ends */
    arrive: () => {
      state = target ?? state;
      target = undefined;
    },
  };
}

export function zoomable(ratio = 1) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  const { camera, ...glide } = moving(0.3, 0.7, ratio);
  const seen = {
    ...SCREEN,
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }: { x: number; y: number }) => ({ x, y }),
    setCustomBBox: () => undefined,
    refresh: () => undefined,
    getCamera: () => camera,
  };
  return {
    it: view(seen, keys),
    ...glide,
    /** Sigma's own glide, as for a double click */
    library: (to: number) => camera.animate({ ratio: to }),
  };
}

// A view of 800 by 400 pixels over a camera that keeps a state, as sigma's does: at ratio 1 the shorter side shows one
// unit of the graph, and `y` grows upwards there, downwards on the screen. The nodes are named by where they stand in
// the view at the start.
export const SIZE = { width: 800, height: 400 };
const PIXELS = {
  inside: { x: 200, y: 100 },
  edge: { x: 798, y: 200 },
  right: { x: 2000, y: 200 },
  above: { x: 400, y: -300 },
};
type Node = keyof typeof PIXELS;
export type At = { x: number; y: number };

export function placed<Id extends string = Node>(
  ratio = 1,
  pixels: Record<Id, At> = PIXELS as unknown as Record<Id, At>,
  size = SIZE,
) {
  const { camera, now, gliding, arrive } = moving(0.5, 0.5, ratio);
  // As if the camera were at `seen`, where that is given
  type Seen = { cameraState: At & { ratio: number } };
  const framed = ({ x, y }: At, seen?: Seen) => {
    const from = seen?.cameraState ?? now();
    return {
      x: from.x + ((x - size.width / 2) * from.ratio) / size.height,
      y: from.y - ((y - size.height / 2) * from.ratio) / size.height,
    };
  };
  const onScreen = ({ x, y }: At, seen?: Seen) => {
    const from = seen?.cameraState ?? now();
    return {
      x: size.width / 2 + ((x - from.x) * size.height) / from.ratio,
      y: size.height / 2 - ((y - from.y) * size.height) / from.ratio,
    };
  };
  const ids = Object.keys(pixels) as Id[];
  // Where the nodes are in the graph, the same at every ratio
  const places = new Map(
    ids.map((id) => [
      id,
      {
        x: 0.5 + (pixels[id].x - size.width / 2) / size.height,
        y: 0.5 - (pixels[id].y - size.height / 2) / size.height,
      },
    ]),
  );
  const all = { nodes: ids.map((id) => ({ id, label: "" })), edges: [] };
  const keys = new Keys();
  const graph = toGraph(all, resolveStyles(all, {}), places, keys);
  const seen = {
    getGraph: () => graph,
    graphToFramedGraph: (place: At) => place,
    setCustomBBox: () => undefined,
    refresh: () => undefined,
    getCamera: () => camera,
    getDimensions: () => size,
    getStagePadding: () => 0,
    getNodeDisplayData: (key: string) => graph.getNodeAttributes(key),
    viewportToFramedGraph: framed,
    viewportToGraph: framed,
    framedGraphToViewport: onScreen,
    graphToViewport: onScreen,
    getCustomBBox: () => null,
    setSetting: () => undefined,
  };
  return {
    it: view(seen, keys),
    places,
    now,
    gliding,
    arrive,
    /** Where the node is in the view */
    seen: (id: Id) => onScreen(places.get(id)!),
    /** Whether the node is in view, away from its edges */
    within: (id: Id) => {
      const { x, y } = onScreen(places.get(id)!);
      return x >= 16 && x <= 784 && y >= 16 && y <= 384;
    },
  };
}

/** 900 nodes in a square, 20 pixels apart where all are seen */
export function crowded() {
  const ids = Array.from({ length: 900 }, (_, i) => `n${i}`);
  const all = { nodes: ids.map((id) => ({ id, label: "" })), edges: [] };
  const places = new Map(
    ids.map((id, i) => [id, { x: i % 30, y: Math.floor(i / 30) }]),
  );
  const keys = new Keys();
  const graph = toGraph(all, resolveStyles(all, {}), places, keys);
  let ratio = 1;
  let limit: number | undefined;
  const it = view(
    {
      getGraph: () => graph,
      // The whole graph is 29 across, in 580 pixels
      graphToFramedGraph: ({ x, y }) => ({ x: x / 29, y: y / 29 }),
      framedGraphToViewport: ({ x, y }) => ({ x: 580 * x, y: 580 * y }),
      viewportToFramedGraph: ({ x, y }) => ({ x: x / 580, y: y / 580 }),
      getDimensions: () => ({ width: 600, height: 600 }),
      setCustomBBox: () => undefined,
      getCustomBBox: () => null,
      refresh: () => undefined,
      setSetting: (_, to) => (limit = to),
      getCamera: () => ({
        get ratio() {
          return ratio;
        },
        getState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
        getPreviousState: () => ({ x: 0.5, y: 0.5, angle: 0, ratio }),
        isAnimating: () => false,
        cancelAnimation: () => undefined,
        setState: (to) => (ratio = to.ratio ?? ratio),
        animate: () => undefined,
      }),
    },
    keys,
  );
  return {
    it,
    /** The camera's ratio, and the least that it may have */
    now: () => ratio,
    limit: () => limit,
    /** The user's own wheel, which sigma puts in the camera */
    wheel: (to: number) => (ratio = to),
    /** The nodes are so many times as far apart */
    spread: (times: number) => {
      const wide = new Map(
        [...places].map(([id, { x, y }]) => [
          id,
          { x: times * x, y: times * y },
        ]),
      );
      putNodes(graph, wide);
      return wide;
    },
  };
}
