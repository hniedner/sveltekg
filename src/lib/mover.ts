import type { CameraState } from "sigma/types";
import { FURTHEST } from "./legible.js";

const GLIDE = { duration: 500 };
const STEP = 1.5;

/** What of the drawing library's camera the view needs */
export interface Camera {
  readonly ratio: number;
  getState(): CameraState;
  getPreviousState(): CameraState;
  isAnimating(): boolean;
  setState(state: Partial<CameraState>): unknown;
  animate(state: Partial<CameraState>, options: typeof GLIDE): unknown;
  cancelAnimation(): unknown;
}

export type Mover = ReturnType<typeof mover>;

/** Moves the camera and knows where a glide of its own goes */
export function mover(camera: Camera, closest: () => number) {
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
  /** By itself, not by the user */
  const isGliding = () => goal !== undefined && camera.isAnimating();
  // Where it is, or where its own glide goes
  const aim = () => ({ ratio: camera.ratio, ...(isGliding() && goal) });
  /** All of that */
  const state = () => ({ ...camera.getState(), ...aim() });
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
  return { isGliding, aim, state, jump, glide, zoom, forget };
}
