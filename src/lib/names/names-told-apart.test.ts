// Names that would be cut alike, and what a name was told before its label changed.
import { expect, test } from "vitest";
import { name, placedIn, wall } from "../../../test/name-crowds.ts";
import type { Name } from "./named.ts";

const FAR = name("", 1000, 1000);
const right = { side: "right", lines: 1, width: 64, only: true } as const;

const scene = (names: readonly Name[], more = {}) =>
  placedIn({ names, ways: [], whole: 1, isGrown: true, ...more });

test("a name that is told apart from its twin is on three lines at most, however close the view comes", () => {
  const label = (last: string) => `${"kettle ".repeat(7)}${last}`;
  // A head of an arrow that stays so far right of the node at every zoom that three lines are too wide before it, and a
  // node that is under four lines only where the whole graph is seen
  const marks = [{ at: 1, x: 0, y: 0, ox: 100, oy: 0, r: 10, free: 0 }];
  const names = [
    // The twin comes first and is cut: this one then stands in full or not at all
    name(label("two"), 0, 600, { room: right }),
    name(label("one"), 0, 0, { room: right }),
    name("", 30, 22),
  ];
  const at = scene(names, { marks });
  expect([...at(1).keys()]).toEqual([0]);
  for (const closer of [1, 2, 4, 8])
    for (const { lines } of at(closer).values())
      expect(lines.length).toBeLessThanOrEqual(3);
});

// Lines above and below a room, so near that only one line of a name fits there, and one just beyond the cut name
const tight = [
  wall(10, -10, 90, -10),
  wall(10, 10, 90, 10),
  wall(75, -4, 75, 4),
].map((way) => ({ ...way, from: 2, to: 2 }));

test("a name keeps what it was cut to, though the whole label that another node had before begins with it", () => {
  const cutName = name("Blorptine potassium", 0, 0, { room: right });
  const cut = scene([cutName, FAR, FAR], { ways: tight })(1).get(0)!;
  expect(cut.lines).toEqual(["Blorptine…"]);
  const full = scene([name("Blorptine", 0, 100, { room: right })])(1).get(0)!;
  // The other node has another label now
  const again = [
    name("Heart", 0, 100, { room: right, kept: full }),
    { ...cutName, kept: cut },
    FAR,
  ];
  expect(scene(again, { ways: tight })(1).get(1)?.lines).toEqual([
    "Blorptine…",
  ]);
});
