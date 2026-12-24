// The places of what does not hang together in a hierarchy: separate graphs, and parts that hang on others by edges
// that do not rank.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import {
  covered,
  DOT,
  dotBoxes,
  lettered,
  nameBoxes,
  ranked,
  WIDE,
} from "../../../test/ranks-places.ts";
import type { GraphData } from "../data.ts";

const bottomUp = { direction: "BT" } as const;
const TALL = { width: 600, height: 1200 };

// So many graphs of a node with so many children, in this order
function families(children: readonly number[]): GraphData {
  const ids = children.flatMap((count, i) => [
    `p${i}`,
    ...Array.from({ length: count }, (_, j) => `p${i}c${j}`),
  ]);
  const edges = children.flatMap((count, i) =>
    Array.from({ length: count }, (_, j) => `p${i}c${j}>p${i}:is_a`),
  );
  return lettered(graph(ids.join(" "), edges.join(" ")), 8);
}

// Each graph's room with its names, on the page: downwards is more
function roomsOf(data: GraphData, view = WIDE) {
  const drawn = ranked(data, bottomUp, view);
  const boxes = [...dotBoxes(drawn), ...nameBoxes(data, drawn)];
  const rooms = new Map<
    string,
    { left: number; top: number; right: number; bottom: number }
  >();
  for (const { id, x, y } of boxes) {
    const of = id.split("c")[0];
    const room = rooms.get(of) ?? {
      left: Infinity,
      top: Infinity,
      right: -Infinity,
      bottom: -Infinity,
    };
    rooms.set(of, {
      left: Math.min(room.left, x[0]),
      right: Math.max(room.right, x[1]),
      top: Math.min(room.top, -y[1]),
      bottom: Math.max(room.bottom, -y[0]),
    });
  }
  return rooms;
}

test.each([
  ["of one size", Array.from({ length: 12 }, () => 1)],
  ["of several sizes", [1, 3, 0, 5, 2, 1, 4, 0, 2]],
  ["of a single node each", Array.from({ length: 30 }, () => 0)],
])("separate graphs %s stand at least a dot apart", (_, children) => {
  for (const view of [WIDE, TALL]) {
    const data = families(children);
    expect(covered(data, ranked(data, bottomUp, view))).toEqual([]);
    const rooms = [...roomsOf(data, view).values()];
    const tooNear = rooms.flatMap((a, i) =>
      rooms
        .slice(i + 1)
        .filter(
          (b) =>
            a.left < b.right + 2 * DOT &&
            b.left < a.right + 2 * DOT &&
            a.top < b.bottom + 2 * DOT &&
            b.top < a.bottom + 2 * DOT,
        ),
    );
    expect(tooNear).toEqual([]);
  }
});

test.each([
  ["wide", WIDE],
  ["tall", TALL],
])(
  "many separate graphs stand in rows about as wide for their height as the %s view",
  (_, view) => {
    const data = families(Array.from({ length: 40 }, () => 1));
    const rooms = [...roomsOf(data, view).values()];
    const of = (side: "left" | "top" | "right" | "bottom") =>
      rooms.map((room) => room[side]);
    const shape =
      (Math.max(...of("right")) - Math.min(...of("left"))) /
      (Math.max(...of("bottom")) - Math.min(...of("top")));
    const wanted = view.width / view.height;
    expect(shape / wanted).toBeGreaterThan(0.6);
    expect(shape / wanted).toBeLessThan(1.7);
  },
);

test("the highest of separate graphs has the top row to itself, the others stand beside each other below", () => {
  // The highest is the last in the data
  const data = lettered(
    graph(
      "a a1 b b1 c c1 t t1 t2 t3",
      "a1>a:is_a b1>b:is_a c1>c:is_a t1>t:is_a t2>t1:is_a t3>t2:is_a",
    ),
    8,
  );
  const { places } = ranked(data, bottomUp);
  const tops = (ids: readonly string[]) => ids.map((id) => -places.get(id)!.y);
  const [a, b, c] = tops(["a1", "b1", "c1"]);
  expect([b, c]).toEqual([a, a]);
  // Its lowest node, the root of bottom to top, is above the others
  expect(Math.max(...tops(["t", "t1", "t2", "t3"]))).toBeLessThan(a);
});

test.each([
  ["its own edge", "u>m2:uses"],
  ["an edge that leads to it", "m2>u:uses"],
])(
  "a part that hangs on another by %s stands beyond what it hangs on",
  (_, edge) => {
    const data = graph("u m m1 m2", `m1>m:is_a m2>m1:is_a ${edge}`);
    const { places } = ranked(lettered(data, 8), bottomUp);
    expect(places.get("u")!.y).toBeLessThan(places.get("m2")!.y);
  },
);

test("parts that hang on each other in a row stand one beyond the other, whatever their size", () => {
  // `v` hangs on `u` only, and is larger than `u`
  const data = graph(
    "m m1 m2 u v v1",
    "m1>m:is_a m2>m1:is_a u>m2:uses v1>v:is_a v>u:uses",
  );
  const { places } = ranked(lettered(data, 8), bottomUp);
  const up = ["m", "m1", "m2", "u", "v", "v1"].map((id) => places.get(id)!.y);
  expect(up).toEqual([...new Set(up)].sort((a, b) => b - a));
});
