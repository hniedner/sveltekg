import type { CameraState } from "sigma/types";
import type { Drawing } from "./drawing.ts";
import type { DrawnGraph, Keys } from "./graph.ts";
import { boxOf, type Place, type Places } from "./layout/place.js";

// Sigma's own state for the whole of its box
const WHOLE: CameraState = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
// Close enough to tell a node from its neighbours, unless the view is closer already
const NEAR = 0.5;
const GLIDE = { duration: 500 };
const STEP = 1.5;
/** The limits of the camera's ratio, which is 1 for the whole graph and less when closer */
export const CLOSEST = 1 / 20;
export const FURTHEST = 4;

export interface View extends Pick<
  Drawing,
  "fit" | "jumpTo" | "glideTo" | "zoom"
> {
  /** The nodes have moved: goes with what it was last sent to */
  readonly follow: (places: Places) => void;
  /** The user moves it: it goes with nothing, until it is sent somewhere again */
  readonly leave: () => void;
  /** The user takes hold of it: it also stops */
  readonly release: () => void;
}

/** What of the drawing library it needs */
interface Seen {
  getGraph(): DrawnGraph;
  graphToFramedGraph(place: Place): Place;
  setCustomBBox(box: ReturnType<typeof boxOf>): unknown;
  refresh(): unknown;
  getCamera(): Camera;
}
interface Camera {
  readonly ratio: number;
  isAnimating(): boolean;
  setState(state: Partial<CameraState>): unknown;
  animate(state: Partial<CameraState>, options: typeof GLIDE): unknown;
  cancelAnimation(): unknown;
}

// Moves the camera and knows where a glide of its own goes
function mover(camera: Camera) {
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
      ratio: Math.min(FURTHEST, Math.max(CLOSEST, ratio)),
    };
    if (still) jump(to);
    else glide(to);
  };
  return { aim, jump, glide, zoom, forget };
}

/** What a drawing shows of the graph */
export function view(sigma: Seen, keys: Keys): View {
  const camera = sigma.getCamera();
  const { aim, jump, glide, zoom, forget } = mover(camera);
  const near = (place: Place) => ({
    ...sigma.graphToFramedGraph(place),
    ratio: Math.min(aim().ratio, NEAR),
  });
  // Sigma scales the graph to its box. The box is held in between, so a node that is added beyond it, or hidden, moves no
  // other on the screen
  const scaleTo = (places: Places) => {
    sigma.setCustomBBox(boxOf(places));
    sigma.refresh();
  };
  const whole = (places: Places) => {
    scaleTo(places);
    jump(WHOLE);
  };
  const at = (id: string) => (places: Places) => {
    scaleTo(places);
    jump(near(places.get(id)!));
  };
  const nowhere = () => undefined;
  let follow: (places: Places) => void = nowhere;
  const goTo = (move: typeof jump) => (id: string) => {
    follow = at(id);
    move(near(sigma.getGraph().getNodeAttributes(keys.of(id))));
  };
  const leave = () => {
    forget();
    follow = nowhere;
  };
  return {
    fit(places) {
      follow = whole;
      whole(places);
    },
    jumpTo: goTo(jump),
    glideTo: goTo(glide),
    zoom(steps, still) {
      follow = nowhere;
      zoom(steps, still);
    },
    follow: (places) => follow(places),
    leave,
    release: () => {
      leave();
      // Sigma lets a view that still moves go on, against the pointer that now holds it
      camera.cancelAnimation();
    },
  };
}
