import type { CameraState } from "sigma/types";
import type { Drawing } from "./drawing.ts";
import type { DrawnGraph, Keys } from "./graph.ts";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { FURTHEST } from "./legible.js";
import { measurer, WHOLE, type Measured } from "./measure.js";
import { pincher, type Touches } from "./pinch.js";

const GLIDE = { duration: 500 };
const STEP = 1.5;

// How near to the edge a node may be, in pixels: less than sigma leaves around the whole graph
const MARGIN = 24;

export interface View extends Pick<
  Drawing,
  | "fit"
  | "jumpTo"
  | "glideTo"
  | "zoom"
  | "pan"
  | "reveal"
  | "stay"
  | "spot"
  | "spots"
> {
  /**
   * The nodes have moved: goes with what it was last sent to, or after a change of the graph goes there once they have
   * arrived
   */
  readonly follow: (places: Places, arrived?: boolean) => void;
  /**
   * The graph or its styles have changed: from now on things are drawn as large, and the view comes as close, as the room
   * between its nodes allows. `size` is their usual radius. To be called before another `graph` is drawn
   */
  readonly measure: (this: void, size: number, graph?: DrawnGraph) => void;
  /** The share of their size that things are drawn at, now or at another ratio of the camera */
  readonly share: (this: void, ratio?: number) => number;
  /**
   * Shows the whole of these places, once the graph is drawn again, until what it returns is called: then all is as it
   * was, also a glide that goes on
   */
  readonly glimpse: (this: void, places: Places) => () => void;
  /** The user moves it: it goes with nothing, until it is sent somewhere again */
  readonly leave: () => void;
  /** Two fingers move and zoom it, or one that is left alone */
  readonly pinch: (this: void, event: Touches) => void;
  /** The user takes hold of it: it also stops */
  readonly release: () => void;
}

// Asks as if the camera were there
interface Seeing {
  readonly cameraState: CameraState;
}

/** What of the drawing library it needs */
interface Seen {
  getGraph(): DrawnGraph;
  graphToFramedGraph(place: Place): Place;
  framedGraphToViewport(place: Place, seen?: Seeing): Place;
  viewportToFramedGraph(spot: Place, seen?: Seeing): Place;
  getDimensions(): { width: number; height: number };
  getCustomBBox(): ReturnType<typeof boxOf> | null;
  setCustomBBox(box: ReturnType<typeof boxOf> | null): unknown;
  refresh(): unknown;
  setSetting(key: "minCameraRatio", ratio: number): unknown;
  getCamera(): Camera;
}
interface Camera {
  readonly ratio: number;
  getState(): CameraState;
  getPreviousState(): CameraState;
  isAnimating(): boolean;
  setState(state: Partial<CameraState>): unknown;
  animate(state: Partial<CameraState>, options: typeof GLIDE): unknown;
  cancelAnimation(): unknown;
}

// Moves the camera and knows where a glide of its own goes
function mover(camera: Camera, closest: () => number) {
  let goal: Partial<CameraState> | undefined;
  const forget = () => {
    goal = undefined;
  };
  // A view still gliding after a drag would move on from here
  const jump = (to: Partial<CameraState>) => {
    forget();
    camera.cancelAnimation();
    camera.setState(to);
  };
  const glide = (to: Partial<CameraState>) => {
    goal = to;
    camera.animate(to, GLIDE);
  };
  // Where it is, or where its own glide goes
  const aim = () => ({
    ratio: camera.ratio,
    ...(camera.isAnimating() && goal),
  });
  const zoom = (steps: number, still: boolean) => {
    const from = aim();
    const ratio = from.ratio / STEP ** steps;
    const to = {
      ...from,
      ratio: Math.min(FURTHEST, Math.max(closest(), ratio)),
    };
    if (still) jump(to);
    else glide(to);
  };
  return { aim, jump, glide, zoom, forget };
}

// How far the view must go along one side for a node to be well inside: then a quarter of the side from the edge, to
// show what lies beyond it too
function toInside(at: number, side: number): number {
  const quarter = side / 4;
  const margin = Math.min(MARGIN, quarter);
  if (at >= margin && at <= side - margin) return 0;
  return at < quarter ? at - quarter : at - side + quarter;
}

type Mover = ReturnType<typeof mover>;

// Moves the view over the graph, from where its own glide goes and at that zoom
function panner(
  sigma: Seen,
  keys: Keys,
  { aim, jump, glide }: Mover,
  leave: () => void,
): Pick<View, "pan" | "reveal"> {
  const camera = sigma.getCamera();
  const goal = () => ({ cameraState: { ...camera.getState(), ...aim() } });
  const by = (x: number, y: number, still: boolean) => {
    const seen = goal();
    const from = sigma.viewportToFramedGraph({ x: 0, y: 0 }, seen);
    const to = sigma.viewportToFramedGraph({ x, y }, seen);
    const { cameraState } = seen;
    leave();
    (still ? jump : glide)({
      ...aim(),
      x: cameraState.x + to.x - from.x,
      y: cameraState.y + to.y - from.y,
    });
  };
  return {
    pan(x, y, still) {
      const { width, height } = sigma.getDimensions();
      by(x * width, -y * height, still);
    },
    reveal(id, still) {
      const graph = sigma.getGraph();
      const key = keys.of(id);
      // What changes while the browser has taken the drawing away is not in it yet
      if (!graph.hasNode(key)) return;
      const place = graph.getNodeAttributes(key);
      const at = sigma.framedGraphToViewport(
        sigma.graphToFramedGraph(place),
        goal(),
      );
      const { width, height } = sigma.getDimensions();
      const [x, y] = [toInside(at.x, width), toInside(at.y, height)];
      if (x !== 0 || y !== 0) by(x, y, still);
    },
  };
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

// Sigma scales the graph to its box. The box is held in between, so a node that is added beyond it, or hidden, moves no
// other on the screen
function scaleTo(sigma: Seen, { scale }: Measured, places: Places): void {
  const box = boxOf(places);
  sigma.setCustomBBox(box);
  scale(box);
  sigma.refresh();
}

// The camera close to a node, by its place or its key
function approach(sigma: Seen, { aim }: Mover, { near }: Measured) {
  const to = (place: Place) => ({
    ...sigma.graphToFramedGraph(place),
    ratio: Math.min(aim().ratio, near()),
  });
  return {
    to,
    toNode: (key: string) => to(sigma.getGraph().getNodeAttributes(key)),
  };
}

// Sends the view somewhere and has it go along while the nodes move
function sender(sigma: Seen, keys: Keys, moves: Mover, measured: Measured) {
  const { jump, glide } = moves;
  const { to, toNode } = approach(sigma, moves, measured);
  const nowhere = () => undefined;
  let follow: (places: Places) => void = nowhere;
  let arrive: () => void = nowhere;
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  const whole = (places: Places) => {
    scaleTo(sigma, measured, places);
    jump(WHOLE);
  };
  const at = (id: string) => (places: Places) => {
    scaleTo(sigma, measured, places);
    jump(to(places.get(id)!));
  };
  const stop = () => {
    follow = nowhere;
    arrive = nowhere;
  };
  const goTo = (move: typeof jump) => (id: string) => {
    follow = held ? nowhere : at(id);
    arrive = () => {
      // Hidden meanwhile, it is not in the graph
      if (sigma.getGraph().hasNode(keys.of(id))) move(toNode(keys.of(id)));
    };
    move(toNode(keys.of(id)));
  };
  return {
    stop,
    fit(places: Places) {
      stop();
      held = false;
      follow = whole;
      whole(places);
      measured.limit();
    },
    jumpTo: goTo(jump),
    glideTo: goTo(glide),
    follow(places: Places, arrived = false) {
      follow(places);
      // Not in each frame: another limit of the view has all drawn once more
      if (arrived) measured.measure();
      if (arrived && held) arrive();
    },
    stay() {
      stop();
      held = true;
    },
  };
}

const glimpser =
  (sigma: Seen, measured: Measured): View["glimpse"] =>
  (places) => {
    const camera = sigma.getCamera();
    const states = [camera.getPreviousState(), camera.getState()];
    const before = sigma.getCustomBBox();
    const back = measured.keep();
    const box = boxOf(places);
    camera.setState(WHOLE);
    sigma.setCustomBBox(box);
    measured.scale(box);
    measured.limit();
    return () => {
      sigma.setCustomBBox(before);
      // Before the camera, which is held to the limit
      back();
      // Sigma lets a view that is let go move on by how it moved last
      states.forEach((state) => camera.setState(state));
    };
  };

/** What a drawing shows of the graph */
export function view(sigma: Seen, keys: Keys): View {
  const camera = sigma.getCamera();
  const measured = measurer(sigma);
  const { measure, share, limit, closest } = measured;
  const moves = mover(camera, closest);
  const { stop, ...sent } = sender(sigma, keys, moves, measured);
  const leave = () => {
    moves.forget();
    stop();
    limit();
  };
  return {
    ...spotter(sigma, keys),
    ...panner(sigma, keys, moves, stop),
    ...sent,
    pinch: pincher(sigma, closest),
    glimpse: glimpser(sigma, measured),
    measure,
    share,
    zoom(steps, still) {
      stop();
      limit();
      moves.zoom(steps, still);
    },
    leave,
    release: () => {
      leave();
      // Sigma lets a view that still moves go on, against the pointer that now holds it
      camera.cancelAnimation();
    },
  };
}
