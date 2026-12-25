// The view over a fake of the drawing library that scales and limits as it does, and graphs of some shapes for it.
import type { GraphData } from "../src/lib/data.ts";
import { Keys, putNodes, toGraph } from "../src/lib/graph.ts";
import { layOut } from "../src/lib/layout/layout.ts";
import { boxOf, type Place, type Places } from "../src/lib/layout/place.ts";
import { resolveStyles } from "../src/lib/style.ts";
import { view } from "../src/lib/view.ts";
import { distance, graph } from "./graphs.ts";

export const SCREEN = { width: 1000, height: 600 };
// What the drawing library leaves free around the whole graph
export const PADDING = 30;
// Of this one beside the graph
export const BESIDE = (PADDING * SCREEN.width) / SCREEN.height;
type State = { x: number; y: number; angle: number; ratio: number };

// What the view is told of the labels as its last argument, given how many pixels one unit of the graph has where the
// whole graph is seen without room for them
export type Ends = NonNullable<Parameters<typeof view>[2]>;
type End = ReturnType<Ends>[number];
// The same of some nodes, by their ids
type Reach = (
  ids: readonly string[],
  zoom: number,
  ratio: number,
) => readonly End[];
/** A label right of the node at a place: how many pixels right of that it ends, and the zoom from which it shows */
export const endAt = ({ x, y }: Place, right: number, from = 0): End => ({
  ...{ x, y, from, right },
  ...{ left: 0, up: 0, down: 0 },
});
const viewing: (
  ...asks: [...Parameters<typeof view>, ends?: Ends, reach?: unknown]
) => ReturnType<typeof view> = view;

// The view over a fake of the drawing library that scales the graph to its box and holds the camera to its limits,
// anew with each setting, as sigma 4.1.2 does
export function staged(
  data: GraphData,
  places: Places,
  size = 10,
  {
    screen = SCREEN,
    ends,
    reach = () => [],
  }: { screen?: typeof SCREEN; ends?: Ends; reach?: Reach } = {},
) {
  const keys = new Keys();
  const drawn = (of: GraphData, at: Places) =>
    toGraph(of, resolveStyles(of, {}), at, keys);
  let shown = drawn(data, places);
  let box = boxOf(places);
  const limits = { minCameraRatio: 1 / 20, maxCameraRatio: 4 };
  let state: State = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
  const setState = (to: Partial<State>) => {
    state = { ...state, ...to };
    state.ratio = Math.min(
      limits.maxCameraRatio,
      Math.max(limits.minCameraRatio, state.ratio),
    );
  };
  // A box without a width or height has one unit of it
  const sides = () => [box.x[1] - box.x[0] || 1, box.y[1] - box.y[0] || 1];
  const longest = () => Math.max(...sides());
  const pixels = () => {
    const [width, height] = sides().map((side) => side / longest());
    // In proportion to the view, which has a pixel where it is hidden
    const [across, down] = [screen.width, screen.height].map((side) =>
      Math.max(1, side),
    );
    const inner = 1 - (2 * PADDING) / Math.min(across, down);
    return Math.min((inner * across) / width, (inner * down) / height);
  };
  const shares: number[] = [];
  const settings: number[] = [];
  const glides: Places[] = [];
  type Seen = { cameraState: State };
  const sigma: Parameters<typeof view>[0] = {
    getGraph: () => shown,
    graphToFramedGraph: ({ x, y }: Place) => ({
      x: 0.5 + (x - (box.x[0] + box.x[1]) / 2) / longest(),
      y: 0.5 + (y - (box.y[0] + box.y[1]) / 2) / longest(),
    }),
    framedGraphToViewport: ({ x, y }: Place, seen?: Seen) => {
      const from = seen?.cameraState ?? state;
      return {
        x: screen.width / 2 + ((x - from.x) * pixels()) / from.ratio,
        y: screen.height / 2 - ((y - from.y) * pixels()) / from.ratio,
      };
    },
    viewportToFramedGraph: ({ x, y }: Place, seen?: Seen) => {
      const from = seen?.cameraState ?? state;
      return {
        x: from.x + ((x - screen.width / 2) * from.ratio) / pixels(),
        y: from.y - ((y - screen.height / 2) * from.ratio) / pixels(),
      };
    },
    getDimensions: () => screen,
    getCustomBBox: () => box ?? null,
    setCustomBBox: (to: typeof box) => {
      box = to;
    },
    refresh: () => shares.push(it.share(1)),
    setSetting: (key: keyof typeof limits, value: number) => {
      settings.push(value);
      limits[key] = value;
      setState(state);
    },
    getCamera: () => ({
      get ratio() {
        return state.ratio;
      },
      getState: () => ({ ...state }),
      getPreviousState: () => ({ ...state }),
      isAnimating: () => false,
      setState,
      animate: (to) => {
        glides.push(it.spots());
        setState(to);
      },
      cancelAnimation: () => undefined,
    }),
  };
  const idOf = (key: string) => shown.getNodeAttribute(key, "node").id;
  const it = viewing(
    sigma,
    keys,
    ends,
    (of: readonly string[], zoom: number, ratio: number) =>
      reach(of.map(idOf), zoom, ratio),
  );
  it.measure(size);
  it.fit(places);
  return {
    it,
    /** The share of the whole graph each time it was drawn, and what the camera was limited to */
    drawn: shares,
    limits: settings,
    /** Where the nodes were seen as each glide of the view began */
    glides,
    /** The nodes have moved, and are still on their way */
    move: (to: Places) => {
      putNodes(shown, to);
      it.follow(to);
    },
    now: () => state,
    /** The user's wheel, which the drawing library turns within its limits */
    wheel: (times: number) => setState({ ratio: state.ratio / times }),
    /** Other data in the same view, as the drawing shows them */
    show: (of: GraphData, at: Places) => {
      it.stay();
      shown = drawn(of, at);
      it.measure(size);
    },
    /** Some of the nodes are hidden, and the others stay */
    replace: (of: GraphData, at: Places) => {
      shown = drawn(of, at);
    },
    /** The nodes have moved to where they stay, as the drawing shows it */
    arrive: (at: Places, still?: boolean) => {
      putNodes(shown, at);
      it.follow(at, true, still);
    },
    /** How far apart two places are on the screen */
    apart: (a: Place, b: Place) =>
      distance(
        sigma.framedGraphToViewport(sigma.graphToFramedGraph(a)),
        sigma.framedGraphToViewport(sigma.graphToFramedGraph(b)),
      ),
  };
}

export const isolated = (count: number) =>
  graph(Array.from({ length: count }, (_, i) => `n${i}`).join(" "));

// So many nodes in rows, 80 apart
export function rows(count: number) {
  const data = isolated(count);
  const places = layOut(data, "grid", {});
  const [a, b] = [places.get("n0")!, places.get("n1")!];
  return { data, places, a, b };
}

// Twelve nodes in three ranks: one, three and eight, whose eight are `aside` apart and whose ranks are `apart`
export function ranks(aside: number, apart: number) {
  const row = (count: number, rank: number) =>
    Array.from({ length: count }, (_, i) => ({
      x: aside * (i - (count - 1) / 2) * (7 / Math.max(1, count - 1)),
      y: -apart * rank,
    }));
  const spots = [...row(1, 0), ...row(3, 1), ...row(8, 2)];
  return {
    data: isolated(12),
    places: new Map(spots.map((place, i) => [`n${i}`, place])),
  };
}
// The same with the ranks one beside the other
function lying(aside: number, apart: number) {
  const { data, places } = ranks(aside, apart);
  const turned = [...places].map(
    ([id, { x, y }]) => [id, { x: -y, y: x }] as const,
  );
  return { data, places: new Map(turned) };
}
export type Shape = { readonly data: GraphData; readonly places: Places };
// So many in one row
export const inLine = (count: number): Shape => ({
  data: isolated(count),
  places: new Map(
    Array.from({ length: count }, (_, i) => [`n${i}`, { x: i, y: 0 }]),
  ),
});

// A label beside each node, as many pixels long as `long` says of it
export const beside =
  ({ places }: Shape, long: (index: number) => number, from = 0): Ends =>
  () =>
    [...places.values()].map((place, i) => endAt(place, 14 + long(i), from));
// Between 60 and 130 pixels, the longest at the right edge
export const ordinary = (index: number) => 60 + (index % 8) * 10;

export type Seen = ReturnType<typeof staged>;
/** How far the nodes are from each edge */
export function margins({ it }: Seen, { width, height } = SCREEN) {
  const { x, y } = boxOf(it.spots());
  return {
    left: x[0],
    right: width - x[1],
    top: y[0],
    bottom: height - y[1],
  };
}
/** The furthest right a label ends that shows at the zoom the graph has now */
export function lastEnd(
  seen: Seen,
  { places }: Shape,
  ends: Ends,
  whole: number,
) {
  const zoom = seen.apart({ x: 0, y: 0 }, { x: 1, y: 0 });
  const drawn = new Map(
    [...places].map(([id, { x }]) => [x, seen.it.spot(id)!.x]),
  );
  return Math.max(
    ...ends(whole)
      .filter(({ from }) => from <= zoom)
      .map(({ x, right }) => drawn.get(x)! + right),
  );
}
export const zoomOf = ({ apart }: Seen) =>
  apart({ x: 0, y: 0 }, { x: 1, y: 0 });

export const SHAPED: Record<string, Shape> = {
  "wider than the view": ranks(130, 140),
  "with ranks from left to right": lying(35, 220),
  "higher than the view": ranks(90, 400),
  // Neighbours are 53 px apart and need 50: once there is room for the labels they are closer than that
  "with just room for its nodes": inLine(18),
};
