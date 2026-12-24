import type { CameraState } from "sigma/types";
import type { Drawing } from "./drawing.ts";
import type { DrawnGraph, Keys } from "./graph.ts";
import { boxOf, type Place, type Places } from "./layout/place.js";
import { measurer, WHOLE, type Ends, type Measured } from "./measure.js";
import { mover, type Camera, type Mover } from "./mover.js";
import { withSides, zoomOf } from "./room.js";
import { pincher, type Touches } from "./pinch.js";

// How near to the edge a node may be, in pixels: less than sigma leaves around the whole graph
const MARGIN = 24;

export interface View extends Pick<
  Drawing,
  | "fit"
  | "jumpTo"
  | "glideTo"
  | "zoom"
  | "pan"
  | "center"
  | "reveal"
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
  ) => void;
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

// How far the view must go along one side for a node to be well inside: then a quarter of the side from the edge, to
// show what lies beyond it too
function toInside(at: number, side: number): number {
  const quarter = side / 4;
  const margin = Math.min(MARGIN, quarter);
  if (at >= margin && at <= side - margin) return 0;
  return at < quarter ? at - quarter : at - side + quarter;
}

// Moves the view over the graph, from where its own glide goes and at that zoom
function panner(
  sigma: Seen,
  keys: Keys,
  { aim, jump, glide }: Mover,
  leave: () => void,
): Pick<View, "pan" | "center" | "reveal"> {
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
    center(place) {
      const { ratio } = aim();
      leave();
      jump({ ...sigma.graphToFramedGraph(place), ratio });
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
const scaler = (sigma: Seen, measured: Measured, ends: Ends) => ({
  ...measured,
  /** From when the graph is drawn again */
  prepare(this: void, places: Places, isWhole: boolean) {
    const box = withSides(boxOf(places));
    // Before it is measured, which sigma does by its box
    sigma.setCustomBBox(box);
    const roomy = measured.scale(box, isWhole ? ends : () => []);
    if (roomy !== box) sigma.setCustomBBox(roomy);
    return roomy;
  },
});
type Scaled = ReturnType<typeof scaler>;

// The camera close to a node, by its place or its key
function approach(
  sigma: Seen,
  { aim }: Pick<Mover, "aim">,
  { near }: Measured,
) {
  const to = (place: Place) => ({
    ...sigma.graphToFramedGraph(place),
    ratio: Math.min(aim().ratio, near()),
  });
  return {
    to,
    toNode: (key: string) => to(sigma.getGraph().getNodeAttributes(key)),
  };
}

const nowhere = () => undefined;

// In frames, a quarter of a second: nobody has yet looked at a picture that moved for less
const SHORT = 15;

// Has the view go along with the nodes, which stand at these places by now
function follower(sigma: Seen, moves: Mover, measured: Scaled) {
  const { jump, glide, aim } = moves;
  const { to, toNode } = approach(sigma, { aim }, measured);
  let shown: Places = new Map();
  const sides = () => Object.values(sigma.getDimensions()).join(" ");
  let seenIn = "";
  // Since the graph was first shown whole
  let frames = 0;
  const draw = (places: Places, isWhole: boolean) => {
    measured.prepare(places, isWhole);
    sigma.refresh();
  };
  const whole = (places: Places) => {
    frames += 1;
    shown = places;
    seenIn = sides();
    draw(places, true);
    jump(WHOLE);
  };
  // How long one unit of the graph is on the screen
  const unit = () => {
    const [from, to] = [0, 1].map((x) =>
      sigma.framedGraphToViewport(sigma.graphToFramedGraph({ x, y: 0 })),
    );
    return Math.hypot(to.x - from.x, to.y - from.y);
  };
  return {
    toNode,
    whole,
    first(this: void, places: Places) {
      frames = 0;
      whole(places);
    },
    /**
     * The labels of nodes that have arrived need room beside the graph: from where it is whole without that it glides
     * there, if the nodes have moved for long enough to be looked at
     */
    glideWhole(this: void, places: Places) {
      const plain = measured.prepare(places, false);
      whole(places);
      const isSame = sigma.getCustomBBox()?.x[1] === plain.x[1];
      if (isSame || frames <= SHORT) return;
      const [x, y] = [plain.x, plain.y].map(([from, to]) => (from + to) / 2);
      const ratio = unit() / zoomOf(plain, sigma.getDimensions());
      jump({ ...sigma.graphToFramedGraph({ x, y }), ratio });
      glide(WHOLE);
    },
    /** Where the view has another size than then */
    wholeAgain(this: void) {
      if (seenIn !== sides()) whole(shown);
    },
    at: (id: string) => (places: Places) => {
      draw(places, false);
      jump(to(places.get(id)!));
    },
  };
}

// Sends the view somewhere and has it go along while the nodes move
function sender(sigma: Seen, keys: Keys, moves: Mover, measured: Scaled) {
  const { jump, glide } = moves;
  const goes = follower(sigma, moves, measured);
  const { toNode, whole, at } = goes;
  let follow: (places: Places) => void = nowhere;
  let arrive: () => void = nowhere;
  // The graph has been changed since it was shown whole: its box stays as it is, or all would move on the screen
  let held = false;
  const stop = () => {
    follow = nowhere;
    arrive = nowhere;
  };
  const goTo = (move: typeof jump) => (id: string) => {
    follow = held ? nowhere : at(id);
    const key = keys.of(id);
    arrive = () => {
      // Hidden meanwhile, it is not in the graph
      if (sigma.getGraph().hasNode(key)) move(toNode(key));
    };
    move(toNode(key));
  };
  // Not in each frame: another limit of the view has all drawn once more
  const end = () => {
    measured.measure();
    if (held) arrive();
  };
  return {
    stop,
    fit(places: Places) {
      stop();
      held = false;
      follow = whole;
      goes.first(places);
      measured.limit();
    },
    jumpTo: goTo(jump),
    glideTo: goTo(glide),
    follow(places: Places, arrived?: boolean, still?: boolean) {
      const isGlide = arrived && !still && follow === whole;
      (isGlide ? goes.glideWhole : follow)(places);
      if (arrived) end();
    },
    stay() {
      stop();
      held = true;
    },
    resized() {
      if (follow === whole) goes.wholeAgain();
    },
  };
}

const glimpser =
  (sigma: Seen, measured: Scaled): View["glimpse"] =>
  (places) => {
    const camera = sigma.getCamera();
    const states = [camera.getPreviousState(), camera.getState()];
    const before = sigma.getCustomBBox();
    const back = measured.keep();
    camera.setState(WHOLE);
    measured.prepare(places, true);
    measured.limit();
    return () => {
      sigma.setCustomBBox(before);
      // Before the camera, which is held to the limit
      back();
      // Sigma lets a view that is let go move on by how it moved last
      states.forEach((state) => camera.setState(state));
    };
  };

/** What a drawing shows of the graph. `ends`: where the labels end that show when it is whole */
export function view(sigma: Seen, keys: Keys, ends: Ends = () => []): View {
  const camera = sigma.getCamera();
  const measured = scaler(sigma, measurer(sigma), ends);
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
