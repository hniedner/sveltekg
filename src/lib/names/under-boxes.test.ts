// A box is under a name as its own node's disc is: whatever the name is to keep off.
import { expect, test } from "vitest";
import { GROWN } from "../../../test/under-reference.ts";
import { spotAt } from "./spots.ts";
import { Things, Under } from "./under.ts";

const nodes = [
  { x: 0, y: 0, size: 8 },
  { x: 1000, y: 0, size: 8 },
];
const FLOOR = 0.5;

test.each([false, true])(
  "a box beside a node is under the name there, also where arrow heads may lie under it: %s",
  (heads) => {
    const box = { x: 20, y: 0, ox: 0, oy: 0, r: 10, free: 0 };
    const right = spotAt("right", { lines: ["name"], w: 40, h: 16 }, 8);
    const until = (covers: (typeof box)[]) => {
      const all = new Things(nodes, [], [], covers);
      const under = new Under(nodes, [], [], [GROWN], 0, all);
      return under.until(0, [right], FLOOR, { heads, beyond: 0, most: 0 })[0];
    };
    expect(until([])).toBe(FLOOR);
    expect(until([box])).toBeGreaterThan(FLOOR);
  },
);
