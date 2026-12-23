// Work that would take longer than a frame may, done in parts.

/** It yields wherever it may be interrupted */
export type Work<Result = void> = Generator<void, Result>;

/** Does a part of so many milliseconds, or somewhat more. Answers whether that was the last */
export function doPart(work: Work, most: number): boolean {
  const end = performance.now() + most;
  while (!work.next().done) if (performance.now() > end) return false;
  return true;
}

/** Does all of it, and answers with what comes of it */
export function finished<Result>(work: Work<Result>): Result {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}
