import type { CameraState } from "sigma/types";
import type { Place } from "./layout/place.ts";
import { FURTHEST } from "./legible.js";

/** What of the drawing library it needs */
interface Seen {
  viewportToFramedGraph(
    spot: Place,
    seen?: { readonly cameraState: CameraState },
  ): Place;
  getCamera(): {
    getState(): CameraState;
    setState(state: Partial<CameraState>): unknown;
  };
}

/** The fingers on the drawing, by now and just before, in pixels */
export interface Touches {
  readonly touches: readonly Place[];
  readonly previousTouches: readonly Place[];
  readonly sigmaDefaultPrevented: boolean;
  preventSigmaDefault(): void;
}

// Their middle, and how far they are apart
function span([a, b]: readonly Place[]) {
  return {
    middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    apart: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
  };
}

const isPair = (places: readonly Place[]) => places.length === 2;

/**
 * Moves and zooms the view with two fingers: what is between them stays there. The drawing library turns the view with
 * them, and when it is told not to it still moves the view as if it had turned (4.1.2). `closest` is the camera's ratio
 * at the closest view
 */
export const pincher =
  (sigma: Seen, closest: () => number) =>
  (event: Touches): void => {
    const { touches, previousTouches, sigmaDefaultPrevented } = event;
    // Prevented where a node is dragged
    if (sigmaDefaultPrevented || !isPair(touches)) return;
    event.preventSigmaDefault();
    if (!isPair(previousTouches)) return;
    const [before, now] = [span(previousTouches), span(touches)];
    const camera = sigma.getCamera();
    const state = camera.getState();
    const wanted = (state.ratio * before.apart) / now.apart;
    const ratio = Math.min(FURTHEST, Math.max(closest(), wanted));
    const held = sigma.viewportToFramedGraph(before.middle);
    const cameraState = { ...state, ratio };
    const there = sigma.viewportToFramedGraph(now.middle, { cameraState });
    camera.setState({
      ratio,
      x: state.x + held.x - there.x,
      y: state.y + held.y - there.y,
    });
  };
