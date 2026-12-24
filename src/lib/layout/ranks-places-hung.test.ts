// Ranks one below the other: the leaves that stand beside the line of their parent, one below the other.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import {
  covered,
  DOT,
  lettered,
  nameBoxes,
  ranked,
} from "../../../test/ranks-places.ts";

const bottomUp = { direction: "BT" } as const;

const leaves = (parent: string, count: number, type = "is_a") =>
  Array.from(
    { length: count },
    (_, i) => `${parent}${type}${i}>${parent}:${type}`,
  );
const familiesOf = (edges: readonly string[], parents: string) => {
  const ids = edges.map((edge) => edge.split(">")[0]);
  return graph(
    [...new Set([...parents.split(" "), ...ids])].join(" "),
    edges.join(" "),
  );
};

// How far below `p` each of its leaves stands, from the top
function below(edges: readonly string[]) {
  const data = lettered(familiesOf(["p>r:is_a", ...edges], "r p"), 8);
  const { places } = ranked(data, bottomUp);
  return data.nodes
    .slice(2)
    .map(({ id }) => Math.round(places.get("p")!.y - places.get(id)!.y))
    .sort((a, b) => a - b);
}

test("between leaves of two relations one row is empty, and none before the first", () => {
  const alone = below(leaves("p", 3));
  const row = alone[1] - alone[0];
  const two = below([...leaves("p", 3), ...leaves("p", 2, "part_of")]);
  expect(two.slice(0, 3)).toEqual(alone);
  expect(two.slice(3)).toEqual([alone[2] + 2 * row, alone[2] + 3 * row]);
});

test("many leaves hang to both sides of the line, half to each, from the same height down", () => {
  const data = lettered(familiesOf(["p>r:is_a", ...leaves("p", 31)], "r p"), 8);
  const drawn = ranked(data, bottomUp);
  const line = drawn.places.get("p")!.x;
  const hung = data.nodes.slice(2).map(({ id }) => drawn.places.get(id)!);
  const sideOf = (sign: number) =>
    hung.filter(({ x }) => sign * (x - line) > 0).map(({ y }) => Math.round(y));
  const [left, right] = [sideOf(-1), sideOf(1)];
  expect(Math.abs(left.length - right.length)).toBe(1);
  expect(left.length + right.length).toBe(31);
  const [more, fewer] = [left, right].sort((a, b) => b.length - a.length);
  expect(more.slice(0, fewer.length)).toEqual(fewer);
  expect(covered(data, drawn)).toEqual([]);
});

test("a side of a line without leaves takes no room for them", () => {
  const data = lettered(
    familiesOf(
      ["p>r:is_a", "q>r:is_a", ...leaves("p", 3), ...leaves("q", 3)],
      "r p q",
    ),
    8,
  );
  const drawn = ranked(data, bottomUp);
  const [first, second] = ["p", "q"].sort(
    (a, b) => drawn.places.get(a)!.x - drawn.places.get(b)!.x,
  );
  const names = nameBoxes(data, drawn);
  const end = Math.max(
    ...names
      .filter(({ id }) => id.startsWith(`${first}is_a`))
      .map(({ x }) => x[1]),
  );
  const free = drawn.places.get(second)!.x - DOT - end;
  expect(free).toBeGreaterThanOrEqual(0);
  expect(free).toBeLessThan(2 * DOT);
});
