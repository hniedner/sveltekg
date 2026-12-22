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

/** Runs in frames to the end; `onframe` hears after each whether that was the last. Returns what stops it. */
export function settle(
  run: Run,
  { now, frame }: Clock,
  onframe: (done: boolean) => void,
): () => void {
  let stopped = false;
  const next = () => {
    const start = now();
    do run.step();
    while (!run.done && now() - start < BUDGET);
    onframe(run.done);
    if (!run.done && !stopped) cancel = frame(next);
  };
  let cancel = frame(next);
  return () => {
    stopped = true;
    cancel();
  };
}

/** The browser's own frames, which rest while the page is hidden */
export const FRAMES: Clock = {
  now: () => performance.now(),
  frame(next) {
    const id = requestAnimationFrame(next);
    return () => cancelAnimationFrame(id);
  },
};
