// The form of a wide hierarchy: many leaves of one parent stand in a block, and a hierarchy that lies on its side has
// none. The numbers are the layout's own units, of which a label is about 100 wide and 20 high.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { layOut } from "./layout.ts";
import { boxOf, type Places } from "./place.ts";
import { graph, spot, terminology } from "../../../test/graphs.ts";

const COLUMN = 130;
const RANK = 140;

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// The nodes with these ids by their height, from the parent's side on, each row from left to right
function rowsOf(places: Places, ids: readonly string[], sign: 1 | -1) {
  const at = spot(places);
  const rows = new Map<number, number[]>();
  for (const id of ids) {
    const y = Math.round(at(id).y * 1e6) / 1e6;
    rows.set(y, [...(rows.get(y) ?? []), at(id).x]);
  }
  return [...rows]
    .sort(([a], [b]) => sign * (b - a))
    .map(([y, xs]) => ({ y, xs: xs.sort((a, b) => a - b) }));
}

// What is wrong with the block that these leaves of `parent` stand in
function flaws(
  places: Places,
  parent: string,
  leaves: readonly string[],
  sign: 1 | -1,
): string[] {
  const rows = rowsOf(places, leaves, sign);
  const wrong: string[] = [];
  if (rows.length < 2) return [`${parent}: ${rows.length} row`];
  if (rows[0].xs.length < 2) wrong.push(`${parent}: one column`);
  const rank = sign * (spot(places)(parent).y - rows[0].y);
  rows.forEach(({ y, xs }, row) => {
    if (xs.some((x, i) => i > 0 && !near(x - xs[i - 1], COLUMN)))
      wrong.push(`${parent}: row ${row} is not ${COLUMN} from node to node`);
    const aside = (xs[0] - rows[0].xs[0]) / COLUMN;
    const shift = row % 2 === 0 ? 0 : 0.5;
    if (!near(aside - shift, Math.round(aside - shift)))
      wrong.push(`${parent}: row ${row} is shifted by ${aside} columns`);
    if (row > 0 && sign * (rows[row - 1].y - y) >= rank)
      wrong.push(`${parent}: row ${row} is as far away as a rank`);
  });
  return wrong;
}

const leaves = (count: number) =>
  Array.from({ length: count }, (_, i) => `leaf${i}`);
const under = (parent: string, ids: readonly string[]) =>
  ids.map((id) => `${id}>${parent}`).join(" ");

const UPRIGHT = [
  ["BT", 1],
  ["TB", -1],
] as const;

test.each(
  UPRIGHT.flatMap(([direction, sign]) =>
    [7, 8, 20, 61].map((count) => [direction, count, sign] as const),
  ),
)(
  "direction %s: %i leaves of one parent stand in a block of shifted rows",
  (direction, count, sign) => {
    const ids = leaves(count);
    const data = graph(`top ${ids.join(" ")}`, under("top", ids));
    const places = layOut(data, "hierarchy", { direction });
    expect(flaws(places, "top", ids, sign)).toEqual([]);
    // Over the middle of what stands under it
    const { x } = boxOf(new Map([...places].filter(([id]) => id !== "top")));
    expect(spot(places)("top").x).toBeCloseTo((x[0] + x[1]) / 2);
  },
);

// Beside some leaves: one more with a second parent, and a node with a child
const family = (count: number): [GraphData, string[]] => {
  const ids = leaves(count);
  const [first, ...rest] = ids;
  return [
    graph(
      `top other ${first} shared branch ${rest.join(" ")} twig`,
      `${first}>top shared>top shared>other branch>top ${under("top", rest)} twig>branch`,
    ),
    ids,
  ];
};

test.each(UPRIGHT)(
  "direction %s: with six leaves of its own a family stands in one row, whatever else is in it",
  (direction, sign) => {
    const [data, ids] = family(6);
    const places = layOut(data, "hierarchy", { direction });
    const [row, ...more] = rowsOf(places, [...ids, "shared", "branch"], sign);
    expect(more).toEqual([]);
    expect(row.xs.map((x) => (x - row.xs[0]) / COLUMN)).toEqual(
      row.xs.map((_, i) => expect.closeTo(i, 6) as number),
    );
  },
);

test.each(UPRIGHT)(
  "direction %s: a leaf with a second parent and a node with a child stand beside the block, and that child beyond it",
  (direction, sign) => {
    const [data, ids] = family(7);
    const places = layOut(data, "hierarchy", { direction });
    expect(flaws(places, "top", ids, sign)).toEqual([]);
    const at = spot(places);
    const rows = rowsOf(places, ids, sign);
    const xs = rows.flatMap((row) => row.xs);
    for (const id of ["shared", "branch"]) {
      expect(at(id).y).toBeCloseTo(rows[0].y);
      const { x } = at(id);
      expect(x < Math.min(...xs) || x > Math.max(...xs)).toBe(true);
    }
    expect(sign * (rows[rows.length - 1].y - at("twig").y)).toBeGreaterThan(0);
  },
);

test("two edges of a leaf to its one parent are no second parent", () => {
  const ids = leaves(9);
  const edges = under("top", ids);
  const data = graph(`top ${ids.join(" ")}`, `${edges} ${edges}`);
  expect(flaws(layOut(data, "hierarchy", {}), "top", ids, 1)).toEqual([]);
});

test.each([
  ["LR", 1],
  ["RL", -1],
] as const)(
  "direction %s: siblings are a label's height apart and ranks a label's width, without a block",
  (direction, sign) => {
    const ids = leaves(9);
    const data = graph(`top ${ids.join(" ")}`, under("top", ids));
    const at = spot(layOut(data, "hierarchy", { direction }));
    const away = ids.map((id) => sign * (at("top").x - at(id).x));
    for (const each of away) expect(each).toBeCloseTo(away[0]);
    expect(away[0]).toBeGreaterThan(200);
    expect(away[0]).toBeLessThan(240);
    const ys = ids.map((id) => at(id).y).sort((a, b) => a - b);
    for (const [i, y] of ys.slice(1).entries()) {
      expect(y - ys[i]).toBeGreaterThan(30);
      expect(y - ys[i]).toBeLessThan(40);
    }
  },
);

// What the data say of each node, without a layout
function read({ nodes, edges }: GraphData) {
  const up = new Map(nodes.map(({ id }) => [id, new Set<string>()]));
  const parents = new Set<string>();
  for (const { source, target } of edges) {
    up.get(source)!.add(target);
    parents.add(target);
  }
  // Parents come first in these data
  const depth = new Map<string, number>();
  for (const [id, over] of up)
    depth.set(id, Math.max(-1, ...[...over].map((it) => depth.get(it)!)) + 1);
  const blocks = new Map<string, string[]>();
  for (const [id, over] of up)
    if (over.size === 1 && !parents.has(id)) {
      const [parent] = over;
      blocks.set(parent, [...(blocks.get(parent) ?? []), id]);
    }
  for (const [parent, ids] of blocks)
    if (ids.length <= 6) blocks.delete(parent);
  return { depth, parents, blocks };
}

const groupBy = <Of>(all: readonly Of[], key: (of: Of) => number) => {
  const groups: Of[][] = [];
  for (const each of all) (groups[key(each)] ??= []).push(each);
  return groups;
};

test.each(
  UPRIGHT.flatMap(([direction, sign]) =>
    [500, 2000].map((size) => [direction, size, sign] as const),
  ),
)(
  "direction %s: in a terminology of %i nodes each rank lies beyond the whole of the next, on one line but for its blocks, and no two nodes share a place",
  (direction, size, sign) => {
    const data = terminology(size);
    const places = layOut(data, "hierarchy", { direction });
    const { depth, blocks } = read(data);
    expect(blocks.size).toBeGreaterThan(5);
    const at = spot(places);
    const blocked = new Set([...blocks.values()].flat());
    const wrong = [...blocks].flatMap(([parent, ids]) =>
      flaws(places, parent, ids, sign),
    );
    const ranks = groupBy([...depth.keys()], (id) => depth.get(id)!);
    const heights = ranks.map((ids) => ids.map((id) => sign * at(id).y));
    heights.slice(1).forEach((below, rank) => {
      if (Math.max(...below) >= Math.min(...heights[rank]))
        wrong.push(`rank ${rank + 1} reaches into the one above it`);
    });
    ranks.forEach((ids, rank) => {
      const lines = new Set(
        ids.filter((id) => !blocked.has(id)).map((id) => at(id).y.toFixed(6)),
      );
      if (lines.size > 1) wrong.push(`rank ${rank} is on ${lines.size} lines`);
    });
    const taken = new Set(
      [...places.values()].map((place) =>
        [place.x, place.y].map((value) => value.toFixed(3)).join(" "),
      ),
    );
    expect(wrong).toEqual([]);
    expect(taken.size).toBe(size);
    expect([...layOut(data, "hierarchy", { direction })]).toEqual([...places]);
  },
);

test.each([500, 2000, 5000])(
  "a terminology of %i nodes is at least three times less wide for its height than with one row to a rank",
  (size) => {
    const data = terminology(size);
    const { depth, parents } = read(data);
    // With one row each node without a child has a column of its own
    const width = COLUMN * (size - parents.size - 1);
    const height = RANK * Math.max(...depth.values());
    const { x, y } = boxOf(layOut(data, "hierarchy", {}));
    expect(width / height / ((x[1] - x[0]) / (y[1] - y[0]))).toBeGreaterThan(3);
  },
);
