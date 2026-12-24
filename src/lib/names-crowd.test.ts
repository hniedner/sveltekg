// Which of the names that show are in the way of one more.
import { expect, test } from "vitest";
import { Crowd } from "./names/crowd.ts";

// A box of 100 by 16 whose middle is at its place, at every zoom
const nameAt = (x: number, y: number) => ({
  ...{ x, y, x0: 0, y0: 0, x1: 0, y1: 0, w: 100, h: 16 },
});
const PHASES = [{ from: 0, to: Infinity, at: 1, by: 0 }];

test("of the names that stand near, only those that it would meet are in the way of one", () => {
  const crowd = new Crowd(1, { x: 100, y: 16 }, PHASES);
  const [over, apart, beneath] = [nameAt(0, 0), nameAt(180, 0), nameAt(20, 60)];
  for (const name of [over, apart, beneath]) crowd.add(name);
  // Zoomed out they would all meet: at 1 and closer only the first does
  expect(crowd.meeting(nameAt(30, 0))).toEqual([over]);
  crowd.remove(over);
  expect(crowd.meeting(nameAt(30, 0))).toEqual([]);
});
