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
  {
    room = RIGHT,
    isPills = false,
    lines = 1,
    free = 0,
    kept = [] as Standing[],
  } = {},
) {
  const at = Array.from({ length: count }, (_, i) => 400 * i);
  const names = at.map((y, i) => name("Heart", 0, y, { room, kept: kept[i] }));
  const far = name("", 9000, 9000);
  // Names with nothing around them, after the others
  const open = Array.from({ length: free }, (_, i) =>
    name("Open", 3000, 400 * i),
  );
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
      .map((way) => ({ ...way, from: i, to: count + free })),
  );
  return placedIn({
    ...{ names: [...names, ...open, far], ways, isPills },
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

test("names that stand on free ground take none of the places over lines from the others", () => {
  const alone = [...hemmed(30)(1).keys()];
  const among = hemmed(30, { free: 40 })(1);
  expect(among.size).toBe(alone.length + 40);
  expect([...among.keys()].filter((i) => i < 30).sort((a, b) => a - b)).toEqual(
    alone,
  );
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

test("one for which its layout has left no room is not brought back over a line in a closer view either", () => {
  const kept: Standing = {
    ...{ lines: ["handle", "northern"], w: 48, h: 32 },
    ...{ x0: 26, y0: 16, x1: 2.25, y1: 1.8000000000000007 },
    side: "right up",
    ground: false,
    from: 1.168,
  };
  const names = [
    name("kettle", -248, -37.5, { size: 8, rank: 1 }),
    name("drum", 79, 46.5, { size: 8, heads: 8, leads: true, rank: 2 }),
    name("lantern northern handle northern amber", -191, -59.5, {
      ...{ size: 8, rank: 3 },
    }),
    // It stood there clear of all lines, 2.3 times as close as the whole graph, and now its line runs there
    name("handle northern", -235, -37.5, { rank: 2, kept }),
  ];
  const ways = [{ points: [-235, -37.5, 79, 46.5], from: 3, to: 1 }];
  const at = placedIn({ names, ways, whole: 0.5 });
  expect([...at(2.5).keys()].sort()).toEqual([0, 1, 2]);
});

test("a name that stood clear of all lines is not kept over lines that now run there, where room is left for it", () => {
  const before = name("Heart", 0, 0);
  // The lines of another node, which is far off
  const far = name("", 9000, 9000);
  const spotOf = (it: typeof before, ways: ReturnType<typeof wall>[]) =>
    placedIn({ names: [it, far], ways, whole: 1, isGrown: true })(1).get(0)!;
  const kept = spotOf(before, []);
  expect(kept).toMatchObject({ side: "right", ground: false });
  // Short ones through its place: as many as a name that finds no free ground may lie over
  const through = [12, 18, 24].map((x) => ({
    ...wall(x, -4, x, 4),
    ...{ from: 1, to: 1 },
  }));
  const room = { side: "above", lines: 1, width: 80 } as const;
  const after = spotOf({ ...before, kept, room }, through);
  expect(after).toMatchObject({ side: "above", ground: false });
});

test("on pills, which cover lines of other nodes only, a name is not brought back over those of its own node", () => {
  const names = [
    name("kettle", -34, 12),
    name("lantern", 49, -13),
    name("kettle", -52, -29, { size: 8 }),
    // Arrow heads end at this one, past which its pill would have to stand
    name("of kettle of lantern", -15, -13, { heads: 8 }),
  ];
  // Its two lines, to the left up and down: under it at every zoom where it would stand below its node
  const ways = [2, 0].map((to) => {
    const points = [names[3], names[to]].flatMap(({ x, y }) => [x, y]);
    return { points, from: 3, to };
  });
  const at = placedIn({ names, ways, whole: 1, isPills: true });
  expect([...at(1).keys()].sort()).toEqual([0, 1, 2]);
});

test("leaves with lines on all sides wait once the few places over lines are taken, nodes that others stand under do not", () => {
  // So many far from each other, each with its room over it, crossed by four lines of another node, two at each side
  const shown = (leads: boolean) => {
    const room = { side: "above", lines: 1, width: 80 } as const;
    const names = Array.from({ length: 20 }, (_, i) =>
      name("Heart", 1000 * i, 0, { room, leads }),
    );
    const far = name("", 0, 9000);
    const ways = names.flatMap(({ x }) =>
      [-14, -12, 12, 14].map((off) => ({
        ...wall(x + off, -300, x + off, 300),
        ...{ from: 20, to: 20 },
      })),
    );
    const scene = { names: [...names, far], ways, whole: 1, isGrown: true };
    return placedIn(scene)(1).size;
  };
  expect(shown(true)).toBe(20);
  expect(shown(false)).toBeGreaterThan(0);
  expect(shown(false)).toBeLessThan(20);
});
