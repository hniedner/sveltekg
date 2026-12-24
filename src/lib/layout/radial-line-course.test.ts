// Between two columns of the radial layout: how a line runs to a neighbour, past the middle, and along a column.
import { expect, test } from "vitest";
import { along, draw, edgesOf, ids } from "../../../test/radial-draws.ts";

const RADIUS = 10;

// Neighbours that the middle ranks under it or uses, one beyond each of two of them, and maybe two nodes above
const family = (isUp: boolean) =>
  edgesOf(
    ...ids("child", 7).map((id) => `${id}>middle`),
    ...ids("used", 5).map((id) => `middle>${id}:uses`),
    ...["deep0>child0", "child1>deep1:uses"],
    ...(isUp ? ["middle>parent", "parent>root"] : []),
  );

// From the end nearer to the middle, the share of the way for which a line keeps the height it has there
function levelFor(on: (share: number) => { y: number }, fromStart: boolean) {
  const at = (share: number) => on(fromStart ? share : 1 - share).y;
  const high = Math.abs(at(1) - at(0));
  let share = 0;
  while (Math.abs(at(share + 0.01) - at(0)) < 0.01 * high) share += 0.01;
  return share;
}

test.each([false, true])(
  "a line of the tree leaves and reaches its nodes level, and stays level for longer from a middle with %s nodes above it",
  (isUp) => {
    const { runs, parents } = draw(family(isUp));
    const tree = runs.filter(
      ({ source, target, a, b }) =>
        Math.abs(a.y - b.y) > 1 &&
        !["parent", "root"].includes(source) &&
        !["parent", "root"].includes(target) &&
        (parents!.get(source) === target || parents!.get(target) === source),
    );
    expect(tree.length).toBeGreaterThan(10);
    const [long, short]: number[][] = [[], []];
    for (const { source, target, a, b, on } of tree) {
      expect([on(0), on(1)]).toEqual([a, b]);
      const off = 0.01 * Math.abs(b.y - a.y);
      expect(Math.abs(on(0.02).y - a.y)).toBeLessThan(off);
      expect(Math.abs(on(0.98).y - b.y)).toBeLessThan(off);
      const isFromSource = parents!.get(target) === source;
      const near = isFromSource ? source : target;
      // The name of the middle and what stands above it have the room there
      (isUp && near === "middle" ? long : short).push(
        levelFor(on, isFromSource),
      );
    }
    expect(Math.min(...short)).toBeGreaterThan(0);
    expect(long.length > 0).toBe(isUp);
    for (const level of long)
      expect(level).toBeGreaterThan(1.3 * Math.max(...short));
  },
);

// All neighbours of one kind, and a further link between each two of them
const linked = (count: number) => {
  const all = ids("n", count);
  return edgesOf(
    ...all.map((id) => `${id}>middle`),
    ...all.flatMap((a, i) =>
      all.slice(i + 1).map((b, j) => (j % 2 ? `${a}>${b}` : `${b}>${a}`)),
    ),
  );
};

// Each line from one column to the other: where it would cross straight, and where it does cross the middle's x
function pastTheMiddle(count: number) {
  const { runs } = draw(linked(count));
  const across = runs.filter(({ a, b }) => a.x * b.x < 0);
  return across.map(({ line, a, b, on }) => {
    const straight = a.y + ((b.y - a.y) * a.x) / (a.x - b.x);
    const y = along(on, 999).reduce((best, point) =>
      Math.abs(point.x) < Math.abs(best.x) ? point : best,
    ).y;
    return { line, straight, y };
  });
}

test.each([6, 12, 20])(
  "of %i neighbours a line from one column to the other passes above the dot of the middle or below its name, and is straight where it does so anyway",
  (count) => {
    const passed = pastTheMiddle(count);
    expect(passed.length).toBeGreaterThan(count);
    for (const { line, straight, y } of passed) {
      // The dot, and below it the first line of the name
      expect(y > RADIUS || y < -(RADIUS + 16)).toBe(true);
      if (straight > 5 * RADIUS || straight < -10 * RADIUS)
        expect(line).toEqual({ bend: 0 });
      // Over or under, whichever is clearly the shorter way
      if (straight > 0) expect(y).toBeGreaterThan(0);
      if (straight < -4 * RADIUS) expect(y).toBeLessThan(0);
    }
  },
);

test("of the lines that are bent over the middle, or under it, one that comes from higher up passes higher", () => {
  const passed = pastTheMiddle(6);
  for (const isOver of [true, false]) {
    const bent = passed
      .filter(({ line, y }) => "bend" in line && line.bend && y > 0 === isOver)
      .sort((a, b) => a.straight - b.straight);
    bent.slice(1).forEach((each, i) => {
      expect(each.y).toBeGreaterThan(bent[i].y - 0.5);
    });
  }
});

test.each([8, 20, 40])(
  "of %i neighbours a link within a column is straight between two rows, and else passes the rows between on the side of the middle, not far",
  (count) => {
    const { runs, at } = draw(linked(count));
    const rows = ids("n", count).map((id) => at(id));
    const within = runs.filter(
      ({ a, b }) => a.x === b.x && a.x !== 0 && b.x !== 0,
    );
    expect(within.length).toBeGreaterThan(count);
    for (const { a, b, on } of within) {
      const [low, high] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
      const between = rows.filter(
        ({ x, y }) => x === a.x && y > low + 1 && y < high - 1,
      );
      const aside = along(on).map(({ x }) => Math.sign(a.x) * (a.x - x));
      expect(Math.min(...aside)).toBeGreaterThanOrEqual(-0.001);
      const most = Math.max(...aside);
      if (between.length === 0) expect(most).toBeCloseTo(0);
      else {
        expect(most).toBeGreaterThan(RADIUS / 2);
        expect(most).toBeLessThan(5 * RADIUS);
      }
    }
  },
);

test("a link that skips a node of the middle's column passes it clear", () => {
  const chain = ids("up", 8).map(
    (id, i) => `${i ? `up${i - 1}` : "middle"}>${id}`,
  );
  const { runs, at } = draw(
    edgesOf(
      ...chain,
      ...ids("child", 30).map((id) => `${id}>middle`),
      "middle>up1",
      ...ids("up", 6).map((id, i) => `${id}>up${i + 2}`),
    ),
  );
  const column = ["middle", ...ids("up", 8)];
  const skips = runs.slice(-7);
  for (const { source, target, on } of skips)
    for (const id of column.filter((id) => id !== source && id !== target))
      for (const { x, y } of along(on, 999))
        expect(Math.hypot(x - at(id).x, y - at(id).y)).toBeGreaterThan(
          0.8 * RADIUS,
        );
});
