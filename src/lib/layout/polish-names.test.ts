// The polishing of a small force graph, and the room of names: a node is moved off the name of another, and only then.
import { expect, test } from "vitest";
import { dice } from "./links.ts";
import type { Place } from "./place.ts";
import { Polish } from "./polish.ts";

const RADIUS = 8;

// Node 1 is put on a place once the names are written, then tried as for as long as a run; the others stand
function isMoved(
  from: Place,
  names: readonly number[],
  others: readonly Place[],
): boolean {
  const [first, ...rest] = others;
  const at = [first, place(1000, 1000), ...rest];
  const scene = { at, radius: RADIUS, names, edges: [] };
  const polish = new Polish(scene, dice(1));
  polish.put(1, from);
  for (let round = 0; round < 12; round += 1) polish.improve(1, round);
  return scene.at[1] !== from;
}

const place = (x: number, y: number) => ({ x, y });

// Nodes that leave a name at 0, 0 room on one side only
const RIGHT = place(36, 0);
const LEFT = place(-36, 0);
const ABOVE = place(0, 30);

interface Case {
  /** How wide the name is in full */
  readonly width: number;
  /** Nodes that take room from it */
  readonly taken: readonly Place[];
  /** Places well within the name as it is then written, and well clear of it */
  readonly on: readonly Place[];
  readonly clear: readonly Place[];
}

const CASES: Record<string, Case> = {
  "at the right": {
    width: 80,
    taken: [],
    on: [place(40, 0), place(88, 0)],
    clear: [place(150, 0), place(-70, 0), place(50, 45), place(50, -45)],
  },
  "at the left, the right being taken": {
    width: 80,
    taken: [RIGHT],
    on: [place(-40, 0), place(-70, 0)],
    clear: [place(-150, 0), place(-50, 45), place(-50, -45)],
  },
  "above, both ends being taken": {
    width: 80,
    taken: [RIGHT, LEFT],
    on: [place(36, 30), place(-36, 30), place(0, 36)],
    clear: [place(90, 30), place(-90, 30), place(0, 65), place(30, -45)],
  },
  "below, all else being taken": {
    width: 80,
    taken: [RIGHT, LEFT, ABOVE],
    on: [place(36, -30), place(-36, -30), place(0, -36)],
    clear: [place(90, -30), place(-90, -30), place(0, -65)],
  },
  "in two lines where it is wider than a name may be": {
    width: 250,
    taken: [],
    on: [place(40, 0), place(120, 0), place(80, 24), place(80, -24)],
    clear: [place(240, 0), place(80, 60)],
  },
  "in two lines at the left, the right being taken": {
    width: 250,
    taken: [RIGHT],
    on: [place(-120, 0), place(-80, 24)],
    clear: [place(-240, 0)],
  },
  "cut where it is much wider than that": {
    width: 1000,
    taken: [],
    on: [place(80, 0), place(150, 0)],
    clear: [place(400, 0), place(80, 60)],
  },
  "in one line where that has room": {
    width: 150,
    taken: [],
    on: [place(130, 0)],
    clear: [place(80, 45), place(230, 0)],
  },
  "in two lines beside its node where one has no room at either side": {
    width: 150,
    taken: [place(140, 0), place(-140, 0)],
    on: [place(60, 22), place(60, -22)],
    clear: [place(-70, 0), place(50, 60)],
  },
};

const wrongly = ({ width, taken, on, clear }: Case) => {
  const names = [width, 0, ...taken.map(() => 0)];
  const moved = (from: Place) => isMoved(from, names, [place(0, 0), ...taken]);
  return [
    ...on.filter((from) => !moved(from)).map((from) => ["stays", from]),
    ...clear.filter(moved).map((from) => ["is moved", from]),
  ];
};

test.each(Object.keys(CASES))(
  "a name written %s: a node on it is moved, one clear of it stays",
  (name) => {
    expect(wrongly(CASES[name])).toEqual([]);
  },
);

test("a node without a name takes no room beside it", () => {
  const moved = [place(30, 0), place(-30, 0), place(0, 40)].filter((from) =>
    isMoved(from, [0, 0], [place(0, 0)]),
  );
  expect(moved).toEqual([]);
});
