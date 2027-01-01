import type { RunOf } from "./drawn.ts";
import type { Places } from "./place.ts";
import type { Positions } from "./positions.ts";

/** Something that is computed step by step */
export interface Run {
  readonly done: boolean;
  step(): void;
}

export interface Clock {
  /** In milliseconds */
  readonly now: () => number;
  /** Calls `next` with the next frame; returns what takes that back */
  readonly frame: (next: () => void) => () => void;
}

// Of the 16 that a frame has, in milliseconds: the rest is for drawing and for the page
const BUDGET = 8;

// Calls `next` in each frame until it answers that it is done; returns what stops it
function inFrames(frame: Clock["frame"], next: () => boolean): () => void {
  let stopped = false;
  const go = () => {
    const done = next();
    if (!done && !stopped) cancel = frame(go);
  };
  let cancel = frame(go);
  return () => {
    stopped = true;
    cancel();
  };
}

/** Runs in frames to the end; `onframe` hears after each whether that was the last. Returns what stops it. */
export const settle = (
  run: Run,
  { now, frame }: Clock,
  onframe: (done: boolean) => void,
): (() => void) =>
  inFrames(frame, () => {
    const start = now();
    do run.step();
    while (!run.done && now() - start < BUDGET);
    const { done } = run;
    onframe(done);
    return done;
  });

// As long as the view glides, in milliseconds
const GLIDE = 500;

/** Tells in each frame which share of a glide has gone by, to 1. Returns what stops it. */
export function glide(
  { now, frame }: Clock,
  onframe: (share: number) => void,
): () => void {
  const start = now();
  return inFrames(frame, () => {
    const share = Math.min(1, (now() - start) / GLIDE);
    onframe(share);
    return share === 1;
  });
}

/**
 * Moves the nodes in frames to where they go; `onframe` hears where they are, and whether they have arrived. What settles
 * tells only then how the edges run
 */
export function follow(
  positions: Positions,
  clock: Clock,
  onframe: (places: Places, done: boolean, runOf?: RunOf) => void,
): () => void {
  const { run } = positions;
  return run
    ? settle(run, clock, (done) => {
        // First: with the last places come the ways of the edges
        const places = positions.follow()!;
        onframe(places, done, done ? positions.runOf : undefined);
      })
    : glide(clock, (share) => onframe(positions.glide(share)!, share === 1));
}

/** The browser's own frames, which rest while the page is hidden */
export const FRAMES: Clock = {
  now: () => performance.now(),
  frame(next) {
    const id = requestAnimationFrame(next);
    return () => cancelAnimationFrame(id);
  },
};
