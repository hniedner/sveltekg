// Frames that run when a test says so.
export function frames() {
  let queued: (() => void)[] = [];
  return {
    frame: (next: () => void) => {
      queued.push(next);
      return () => {
        queued = queued.filter((other) => other !== next);
      };
    },
    /** Runs what is queued; false when nothing was */
    run(): boolean {
      const now = queued;
      queued = [];
      now.forEach((next) => next());
      return now.length > 0;
    },
  };
}

export function runFrames(clock: ReturnType<typeof frames>) {
  for (let count = 0; clock.run(); count += 1)
    if (count === 2000) throw new Error("the frames do not end");
}
