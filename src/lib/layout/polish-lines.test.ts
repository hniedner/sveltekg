// The polishing of a small force graph and its lines: none left across another, through a node or through a name, and
// names kept off them.
import { expect, test } from "vitest";
import { boxAt, passes } from "./boxes.ts";
import { dice } from "./links.ts";
import type { Place } from "./place.ts";
import { Polish } from "./polish.ts";

const RADIUS = 8;

const place = (x: number, y: number) => ({ x, y });

function stage(
  at: readonly Place[],
  { names = [] as number[], edges = [] as [number, number][], long = 0 },
) {
  const scene = {
    at: [...at],
    radius: RADIUS,
    names: at.map((_, i) => names[i] ?? 0),
    edges,
    long,
  };
  const polish = new Polish(scene, dice(1));
  const run = (node: number) => {
    for (let round = 0; round < 12; round += 1) polish.improve(node, round);
    return scene.at[node];
  };
  return { polish, run, at: scene.at };
}

// Well within a name of 100 at the right of a node at 0, 0
const NAME = boxAt(60, 0, [30, 30, 4, 4]);

test("a node is moved across a line rather than left with its own line across it", () => {
  // Its line has the best length already
  const { run } = stage(
    [place(0, 20), place(0, -50), place(-900, 0), place(900, 0)],
    {
      edges: [
        [0, 1],
        [2, 3],
      ],
      long: 100,
    },
  );
  expect(run(0).y).toBeLessThan(0);
});

test.each([
  ["another node", 0, boxAt(0, 0, [8, 8, 8, 8])],
  ["the name of another node", 100, NAME],
])(
  "a node whose line runs through %s is moved so that it does not",
  (_, width, taken) => {
    const x = (taken.left + taken.right) / 2;
    // Its end is put there once the names are written
    const { polish, run, at } = stage(
      [place(1000, 100), place(x, -100), place(0, 0)],
      { names: [0, 0, width], edges: [[0, 1]], long: 200 },
    );
    polish.put(0, place(x, 100));
    const moved = run(0);
    expect(passes(moved, at[1], taken)).toBe(false);
  },
);

test("a name is written where no line runs through it", () => {
  // A line stands where the name would be at the right
  const { polish, at } = stage(
    [place(0, 0), place(1000, 1000), place(50, -300), place(50, 300)],
    { names: [100], edges: [[2, 3]] },
  );
  const moved = (from: Place) => {
    polish.put(1, from);
    polish.improve(1, 0);
    return at[1] !== from;
  };
  expect([moved(place(-62, 0)), moved(place(90, 0))]).toEqual([true, false]);
});

test("a node is moved to where its own name has room", () => {
  // Their dots are on every side of its name, and clear of its own
  const around = [place(38, 0), place(-38, 0), place(0, 32), place(0, -32)];
  const { run } = stage([place(0, 0), ...around], { names: [80] });
  expect(run(0)).not.toEqual(place(0, 0));
});

test("after a node has been tried its name is kept free where the node is", () => {
  const { polish, at } = stage([place(0, 0), place(1000, 1000)], {
    names: [100],
  });
  polish.improve(0, 0);
  expect(at[0]).toEqual(place(0, 0));
  // Along the name
  const on = [place(40, 0), place(70, 0), place(100, 0)];
  const stayed = on.filter((from) => {
    polish.put(1, from);
    polish.improve(1, 0);
    return at[1] === from;
  });
  expect(stayed).toEqual([]);
});
