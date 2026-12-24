// The radial layout in one column: where its nodes stand, by rank and row, and which names have two lines.
import { expect, test } from "vitest";
import {
  drawNarrow,
  edgesOf,
  ids,
  NARROW,
} from "../../../test/radial-draws.ts";

const under = (count: number) =>
  ids("child", count).map((id) => `${id}>middle`);

// Above the middle a chain of so many
const chain = (count: number) =>
  ids("up", count).map((id, i) => `${i === 0 ? "middle" : `up${i - 1}`}>${id}`);

// Above the middle so many, each under both of the rank above, so that each rank is a step further right
const lattice = (ranks: number) =>
  Array.from({ length: ranks }, (_, i) =>
    ["a", "b"].flatMap((side) =>
      i === 0
        ? [`middle>${side}0`]
        : ["a", "b"].map((from) => `${from}${i - 1}>${side}${i}`),
    ),
  ).flat();

test.each([
  [1, ["middle"]],
  [2, ["middle", "other"]],
  [3, ["middle", "other", "third"]],
])(
  "%i nodes in the middle stand one over the other, with the same free above them as below",
  (_, center) => {
    const { at, sizes } = drawNarrow(
      edgesOf(
        ...under(3),
        ...chain(2),
        ...center.slice(1).map((id) => `x>${id}`),
      ),
      center,
    );
    const middles = center.map((id) => at(id).y).sort((a, b) => b - a);
    expect(center.map((id) => at(id).x)).toEqual(center.map(() => 0));
    middles.slice(1).forEach((y, i) => {
      expect(middles[i] - y).toBeCloseTo(sizes!.row);
    });
    const belows = [...under(3), ...center.slice(1).map(() => "x>")].map(
      (edge) => at(edge.split(">")[0]).y,
    );
    const gap = at("up0").y - middles[0];
    expect(middles.at(-1)! - Math.max(...belows)).toBeCloseTo(gap);
    // The name of the middle has more room than a row
    expect(gap).toBeGreaterThan(sizes!.row);
    expect(at("up1").y - at("up0").y).toBeCloseTo(sizes!.row);
  },
);

test.each([2, 4, 8])(
  "a step of rank is a step of the same width, above and below, with %i ranks above",
  (ranks) => {
    const { at, sizes, parents } = drawNarrow(
      edgesOf(...under(2), "deep>child0", "deeper>deep", ...lattice(ranks)),
    );
    const step = at("child0").x;
    expect(step).toBeGreaterThan(20 * sizes!.scale);
    expect(at("deep").x).toBeCloseTo(2 * step);
    expect(at("deeper").x).toBeCloseTo(3 * step);
    // Above the middle each node is to the right of the one that it stands under
    const above = ids("a", ranks).concat(ids("b", ranks));
    const rises = above
      .filter((id) => parents!.has(id))
      .map((id) => at(id).x - at(parents!.get(id)!).x);
    expect(rises.length).toBeGreaterThan(0);
    const high = Math.min(...rises);
    expect(high).toBeGreaterThan(0);
    for (const rise of rises) expect(rise).toBeCloseTo(high);
    // All steps together leave the names half of the view
    const widest = Math.max(...above.map((id) => at(id).x));
    expect(widest).toBeLessThan((NARROW.width / 2) * sizes!.scale);
  },
);

test.each([
  ["neighbours", ids("child", 80), under(80)],
  ["nodes above the middle", ids("up", 8), [...under(80), ...chain(8)]],
])(
  "where rows are close, many %s stand side by side, from the one at the column's middle outwards",
  (_, all, edges) => {
    const { at, sizes } = drawNarrow(edgesOf(...edges));
    expect(sizes!.row / sizes!.scale).toBeLessThan(16);
    const places = all.map(at);
    const least = Math.min(...places.map(({ x }) => x));
    expect(
      new Set(places.map(({ x }) => Math.round(x - least))).size,
    ).toBeGreaterThan(1);
    // The row next to the middle is the leftmost
    const next = places.reduce((a, b) =>
      Math.abs(b.y) < Math.abs(a.y) ? b : a,
    );
    expect(next.x).toBeCloseTo(least);
  },
);

test.each([
  ["few rows", 3, 2],
  ["many rows", 40, 1],
])(
  "in one column with %s (%i neighbours) a name has %i lines, but one from whose node lines lead down has one",
  (_, count, lines) => {
    const { names } = drawNarrow(edgesOf(...under(count), "deep>child0"));
    expect(names!.get("child1")!.lines).toBe(lines);
    expect(names!.get("deep")!.lines).toBe(lines);
    expect(names!.get("child0")!.lines).toBe(1);
    expect(names!.get("middle")!.lines).toBe(1);
  },
);
