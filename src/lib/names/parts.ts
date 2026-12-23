// Work that would take longer than a frame may, done in parts.

/** It yields wherever it may be interrupted */
export type Work<Result = void> = Generator<void, Result>;

// How often the clock is asked, which takes time as well
const OFTEN = 4;

/** Does a part of so many milliseconds, or somewhat more. Answers whether that was the last */
export function doPart(work: Work, most: number): boolean {
  const end = performance.now() + most;
  for (let i = 1; !work.next().done; i += 1)
    if (i % OFTEN === 0 && performance.now() > end) return false;
  return true;
}

/** Does all of it, and answers with what comes of it */
export function finished<Result>(work: Work<Result>): Result {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}
