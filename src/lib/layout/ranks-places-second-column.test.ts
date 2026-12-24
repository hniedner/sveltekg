// So many leaves of one node, side by side, that they stand down one column and on down a second one.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import {
  covered,
  DOT,
  lettered,
  nameBoxes,
  ranked,
} from "../../../test/ranks-places.ts";

const LEAVES = Array.from({ length: 39 }, (_, i) => `l${i}`);
// Beside the node that holds them, a chain that goes a rank further than they do
const family = graph(
  ["r p q s t", ...LEAVES].join(" "),
  [
    "p>r:is_a q>r:is_a s>q:is_a t>s:is_a",
    ...LEAVES.map((id) => `${id}>p:is_a`),
  ].join(" "),
);

const views = [
  { width: 1280, height: 720 },
  { width: 820, height: 560 },
  { width: 1600, height: 300 },
];

test.each(views)(
  "in a view of $width x $height the second column is as long as the first and half a row lower",
  (view) => {
    const data = lettered(family, 12);
    const drawn = ranked(data, { direction: "RL" }, view);
    const at = LEAVES.map((id) => drawn.places.get(id)!);
    const columns = [...new Set(at.map(({ x }) => x))].sort((a, b) => a - b);
    expect(columns).toHaveLength(2);
    const [first, second] = columns.map((column) =>
      at.filter(({ x }) => x === column).map(({ y }) => -y),
    );
    expect([first.length, second.length]).toEqual([20, 19]);
    const row = first[1] - first[0];
    // Each of the second between two of the first, so that its edge runs between their names
    second.forEach((down, i) =>
      expect(down).toBeCloseTo(first[i] + row / 2, 6),
    );
    expect(covered(data, drawn)).toEqual([]);
    // What stands in the next rank begins beyond the names of the second column
    const names = nameBoxes(data, drawn);
    const end = Math.max(
      ...names.filter(({ id }) => LEAVES.includes(id)).map(({ x }) => x[1]),
    );
    expect(drawn.places.get("t")!.x - DOT).toBeGreaterThan(end);
  },
);
