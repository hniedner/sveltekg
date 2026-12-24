// A plain name that finds no free ground where the whole graph is seen: a few of the most important stand over lines.
import { expect, test } from "vitest";
import { name, placedIn, wall } from "../../../test/name-crowds.ts";
import type { NameRoom } from "../layout/drawn.ts";
import type { Standing } from "./named.ts";

const RIGHT: NameRoom = { side: "right", lines: 1, width: 100 };

// So many nodes far from each other, with lines of other nodes that begin at each: to the right, up and down, and one that
// shuts the left. A name beside them is in no line's way nowhere
function hemmed(
  count: number,
  { room = RIGHT, isPills = false, lines = 1, kept = [] as Standing[] } = {},
) {
  const at = Array.from({ length: count }, (_, i) => 400 * i);
  const names = at.map((y, i) => name("Heart", 0, y, { room, kept: kept[i] }));
  const far = name("", 9000, 9000);
  const ways = at.flatMap((y, i) =>
    Array.from({ length: lines }, (_, k) => [
      wall(0, y, 100, y + k / 10),
      wall(0, y, -100, y + k / 10),
      wall(0, y, k / 10, y + 100),
      wall(0, y, k / 10, y - 100),
      wall(0, y, 100, y + 60 + k / 10),
      wall(0, y, 100, y - 60 - k / 10),
      wall(0, y, -100, y + 60 + k / 10),
      wall(0, y, -100, y - 60 - k / 10),
    ])
      .flat()
      .map((way) => ({ ...way, from: i, to: count })),
  );
  return placedIn({
    ...{ names: [...names, far], ways, isPills },
    ...{ whole: 1, isGrown: true },
  });
}

test("a name with lines of its node on all sides stands over them on a ground, unless they are many", () => {
  const spot = hemmed(1)(1).get(0);
  expect(spot?.ground).toBe(true);
  expect(hemmed(1, { lines: 4 })(1).size).toBe(0);
});

test("in one column it waits: over its own row it would be read as another's", () => {
  expect(hemmed(1, { room: { ...RIGHT, only: true } })(1).size).toBe(0);
});

test("in a graph of any size the same small number of them do, the most important", () => {
  const [some, more] = [30, 90].map((count) => [...hemmed(count)(1).keys()]);
  expect(some.length).toBeGreaterThan(1);
  expect(some.length).toBeLessThan(30);
  expect(some).toEqual(some.map((_, i) => i));
  expect(more).toEqual(some);
});

test("once they stand there they stay as the graph grows, and no more join them", () => {
  const before = hemmed(30)(1);
  const last = [...before.values()];
  // The new ones come first
  const kept = [...Array<Standing>(5), ...last];
  const after = hemmed(35, { kept })(1);
  expect([...after.keys()]).toEqual(last.map((_, i) => i + 5));
  expect([...after.values()].map(({ side }) => side)).toEqual(
    last.map(({ side }) => side),
  );
});

test("where all stood over lines before, as on pills, they are no more by that", () => {
  const usual = hemmed(30)(1);
  const kept = Array<Standing>(30).fill(usual.get(0)!);
  expect([...hemmed(30, { kept })(1).keys()]).toEqual([...usual.keys()]);
});
