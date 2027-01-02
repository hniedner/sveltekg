import type { CameraState } from "sigma/types";
import type { Drawing } from "./drawing.ts";
import type { Reach } from "./fit-some.ts";
import type { DrawnGraph, Keys } from "./graph.ts";
import type { Sized } from "./box/drawn.ts";
import type { Cover } from "./names/choice.ts";
import { bulgeOf } from "./edge-line.js";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { underButtons, withBoxes } from "./box/bounds.js";
import { measurer, WHOLE, type Ends, type Measured } from "./measure.js";
import type { Begins } from "./keep.ts";
import { mover, type Camera } from "./mover.js";
import { undoable } from "./picture-size.js";
import { middleOf, withSides } from "./room.js";
import { sender } from "./sent.js";
import { panner } from "./pan.js";
import { pincher, type Touches } from "./pinch.js";

export interface View extends Pick<
  Drawing,
  | "fit"
  | "jumpTo"
  | "glideTo"
  | "fitTo"
  | "zoom"
  | "pan"
  | "center"
  | "reveal"
  | "isSeen"
  | "stay"
  | "spot"
  | "spots"
> {
  /**
   * The nodes have moved: goes with what it was last sent to, or after a change of the graph goes there once they have
   * arrived
   */
  readonly follow: (places: Places, arrived?: boolean, still?: boolean) => void;
  /**
   * The graph or its styles have changed: from now on things are drawn as large, and the view comes as close, as the room
   * between its nodes allows. `size` is their usual radius. To be called before another `graph` is drawn
   */
  readonly measure: (
    this: void,
    size: number,
    graph?: DrawnGraph,
    apart?: number | null,
    inPixels?: boolean,
    /** The boxes of its nodes, of hidden ones too: with any it is drawn to scale */
    sized?: Pick<Sized, "of">,
  ) => void;
  /** All of these places, with the boxes and the lines that bend */
  readonly bounds: (this: void, places: Places) => ReturnType<typeof boxOf>;
  /** The view may come as close as this ratio */
  readonly limit: (this: void, ratio?: number) => void;
  /** Whether the graph is drawn to scale, as with a box */
  readonly isScaled: (this: void) => boolean;
  /**
   * The middle of the view that shows the whole graph, in the graph. None once the graph has changed and the view was sent
   * to some of its nodes: that view is one of the graph from before then
   */
  readonly middle: (this: void) => Place | undefined;
  /** The share of their size that things are drawn at, now or at another ratio of the camera */
  readonly share: (this: void, ratio?: number) => number;
  /**
   * Shows the whole of these places, once the graph is drawn again, until what it returns is called: then all is as it
   * was, also a glide that goes on
   */
  readonly glimpse: (this: void, places: Places) => () => void;
  /** It has another size: the labels beside a graph that is shown whole need other room */
  readonly resized: (this: void) => void;
  /** The user moves it: it goes with nothing, until it is sent somewhere again */
  readonly leave: (this: void) => void;
  /** Two fingers move and zoom it, or one that is left alone */
  readonly pinch: (this: void, event: Touches) => void;
  /** The user takes hold of it: it stops, and is not theirs until they move it */
  readonly press: (this: void) => void;
  /** The user has let go of it: what they have not moved goes on */
  readonly lift: (this: void) => void;
}

// Asks as if the camera were there
interface Seeing {
  readonly cameraState: CameraState;
}

/** What of the drawing library it needs */
export interface Seen {
  getGraph(): DrawnGraph;
  graphToFramedGraph(place: Place): Place;
  framedGraphToViewport(place: Place, seen?: Seeing): Place;
  viewportToFramedGraph(spot: Place, seen?: Seeing): Place;
  getDimensions(): { width: number; height: number };
  getCustomBBox(): ReturnType<typeof boxOf> | null;
  setCustomBBox(box: ReturnType<typeof boxOf> | null): unknown;
  refresh(): unknown;
  setSetting(key: "minCameraRatio" | "maxCameraRatio", ratio: number): unknown;
  getCamera(): Camera;
}

// Where the nodes are in the view
function spotter(sigma: Seen, keys: Keys): Pick<View, "spot" | "spots"> {
  const spotOf = (place: Place) =>
    sigma.framedGraphToViewport(sigma.graphToFramedGraph(place));
  return {
    spot(id) {
      const graph = sigma.getGraph();
      const key = keys.of(id);
      return graph.hasNode(key)
        ? spotOf(graph.getNodeAttributes(key))
        : undefined;
    },
    spots: () =>
      new Map(
        sigma
          .getGraph()
          .mapNodes((_, drawn) => [drawn.node.id, spotOf(drawn)] as const),
      ),
  };
}

// Lines that bend may lie further out than all nodes, at each side by so much of the graph's length: hundreds between two
// nodes would else leave the others too small to be seen
const BULGE = 1 / 4;

type Box = ReturnType<typeof boxOf>;

function withBulges(graph: DrawnGraph, { x, y }: Box): Box {
  const most = BULGE * Math.max(x[1] - x[0], y[1] - y[0]);
  const wider: Box = { x: [...x], y: [...y] };
  graph.forEachEdge((_key, edge, _source, _target, from, to) => {
    if (edge.path !== "curved") return;
    const at = bulgeOf(from, to, edge);
    for (const side of ["x", "y"] as const) {
      const [low, high] = wider[side];
      wider[side] = [Math.min(low, at[side]), Math.max(high, at[side])];
    }
  });
  const held = (
    [low, high]: [number, number],
    [from, to]: [number, number],
  ): [number, number] => [
    Math.max(from, low - most),
    Math.min(to, high + most),
  ];
  return { x: held(x, wider.x), y: held(y, wider.y) };
}

// Sigma scales the graph to its box. The box is held in between, so a node that is added beyond it, or hidden, moves no
// other on the screen
function scaler(
  sigma: Seen,
  measured: Measured,
  ends: Ends,
  buttons: () => Cover | undefined,
) {
  let boxOfNode: Sized["of"] = () => undefined;
  // Of all the places, also of nodes that are hidden: when they show again the view is right for them
  const bounds = (places: Places) => {
    const boxes = [...places].map(([id, at]) => [boxOfNode(id), at] as const);
    const all = withBulges(sigma.getGraph(), boxOf(places));
    return withSides(withBoxes(all, boxes));
  };
  /** From when the graph is drawn again */
  const prepare = (places: Places, isWhole: boolean) => {
    const graph = sigma.getGraph();
    const box = bounds(places);
    // Before it is measured, which sigma does by its box
    sigma.setCustomBBox(box);
    const over = buttons();
    const allEnds: Ends = (zoom, again) => {
      const middle = again ?? middleOf(box)!;
      return [
        ...ends(zoom, again),
        ...underButtons(graph, over, middle, sigma.getDimensions(), zoom),
      ];
    };
    const roomy = measured.scale(box, isWhole ? allEnds : () => []);
    if (roomy !== box) sigma.setCustomBBox(roomy);
    return roomy;
  };
  return {
    ...measured,
    ...{ ends, bounds, prepare },
    measureShown: ((size, graph, apart, inPixels, sized) => {
      boxOfNode = sized?.of ?? (() => undefined);
      const isScaled = sized !== undefined;
      measured.measure(size, graph, apart, inPixels, isScaled);
    }) satisfies View["measure"],
    /** Asks as if the whole of these places were shown, in a box for which all is measured until then */
    asWhole<Answer>(
      this: void,
      places: Places,
      ask: (box: ReturnType<typeof boxOf>) => Answer,
    ): Answer {
      const [before, back] = [sigma.getCustomBBox(), measured.keep()];
      const answer = ask(prepare(places, true));
      sigma.setCustomBBox(before);
      back();
      return answer;
    },
  };
}
export type Scaled = ReturnType<typeof scaler>;

function glimpser(
  sigma: Seen,
  measured: Scaled,
  middle: View["middle"],
): Pick<View, "glimpse" | "middle"> {
  let isOn = false;
  const glimpse: View["glimpse"] = (places) => {
    isOn = true;
    const camera = sigma.getCamera();
    const states = [camera.getPreviousState(), camera.getState()];
    const before = sigma.getCustomBBox();
    const back = measured.keep();
    return undoable(
      () => () => {
        isOn = false;
        sigma.setCustomBBox(before);
        // Before the camera, which is held to the limit
        back();
        // Sigma lets a view that is let go move on by how it moved last
        states.forEach((state) => camera.setState(state));
      },
      () => {
        camera.setState(WHOLE);
        measured.prepare(places, true);
        measured.limit();
        return () => undefined;
      },
    );
  };
  return {
    glimpse,
    // The whole graph is in it as it is now, wherever the view is
    middle: () => (isOn ? middleOf(sigma.getCustomBBox()) : middle()),
  };
}

/**
 * What a drawing shows of the graph. `ends`: where the labels end that show when it is whole; `reach`: those of some of its
 * nodes
 */
export function view(
  sigma: Seen,
  keys: Keys,
  ends: Ends = () => [],
  reach: Reach = () => [],
  buttons: () => Cover | undefined = () => undefined,
  first?: Begins,
): View {
  const camera = sigma.getCamera();
  const measured = scaler(sigma, measurer(sigma), ends, buttons);
  const { measureShown, share, limit, closest, isScaled } = measured;
  const moves = mover(camera, closest);
  const { stop, press, middle, ...sent } = sender(
    sigma,
    keys,
    moves,
    measured,
    reach,
    first,
  );
  const leave = () => {
    moves.forget();
    stop();
    limit();
  };
  return {
    ...spotter(sigma, keys),
    ...panner(sigma, keys, moves, share, stop),
    ...sent,
    pinch: pincher(sigma, closest),
    ...glimpser(sigma, measured, middle),
    measure: measureShown,
    bounds: measured.bounds,
    limit,
    share,
    isScaled,
    zoom(steps, still) {
      stop();
      limit();
      moves.zoom(steps, still);
    },
    leave,
    press() {
      press();
      moves.forget();
      limit();
      // Sigma lets a view that still moves go on, against the pointer that now holds it
      camera.cancelAnimation();
    },
  };
}
