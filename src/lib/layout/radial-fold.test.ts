// The radial layout in a view that has no room for two columns with their names: the same picture in a single one.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";
import type { Place } from "./place.ts";
import { pointOn } from "./line.ts";

const WIDE = 1280;
const NARROW = 390;

const ids = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${prefix}${i}`);

const KINDS = {
  treats: ids("drug", 7),
  affects: ids("gene", 5),
  is_a: ids("child", 6),
};

const EDGES = [
  { source: "middle", target: "parent", type: "is_a" },
  { source: "parent", target: "root", type: "is_a" },
  ...Object.entries(KINDS).flatMap(([type, all]) =>
    all.map((source) => ({ source, target: "middle", type })),
  ),
];

const dataOf = (edges: typeof EDGES): GraphData => ({
  nodes: [
    ...new Set(edges.flatMap(({ source, target }) => [source, target])),
  ].map((id) => ({ id, label: `The name of ${id}` })),
  edges,
});

const drawn = (width: number, edges = EDGES, height = 720) =>
  arrange(
    dataOf(edges),
    "radial",
    { center: ["middle"] },
    {
      width: (text) => 7 * text.length,
      line: 16,
      view: { width, height },
    },
  );

// What stands beside or below the middle, as it is read: down the left column and on down the right one
function read(places: ReadonlyMap<string, Place>) {
  const all = Object.values(KINDS)
    .flat()
    .map((id) => ({ id, ...places.get(id)! }));
  const down = (some: typeof all) => [...some].sort((a, b) => b.y - a.y);
  return [
    down(all.filter(({ x }) => x < 0)),
    down(all.filter(({ x }) => x >= 0)),
  ].filter((column) => column.length > 0);
}

const kindOf = (id: string) => id.replace(/\d+/, "");

test("a narrow view has one column, with all in the order of the two columns of a wide one", () => {
  const [wide, narrow] = [WIDE, NARROW].map((width) =>
    read(drawn(width).places),
  );
  expect([wide.length, narrow.length]).toEqual([2, 1]);
  const order = wide.flat().map(({ id }) => id);
  expect(narrow[0].map(({ id }) => id)).toEqual(order);
});

test.each([WIDE, NARROW])(
  "in a view %i wide neighbours of one kind stand together, with a gap before the next kind",
  (width) => {
    for (const column of read(drawn(width).places)) {
      const steps = column.slice(1).map(({ id, y }, i) => ({
        isNext: kindOf(id) !== kindOf(column[i].id),
        high: column[i].y - y,
      }));
      const row = Math.min(...steps.map(({ high }) => high));
      for (const { isNext, high } of steps)
        expect(high / row).toBeCloseTo(isNext ? 2 : 1);
      expect(steps.filter(({ isNext }) => isNext).length).toBe(
        new Set(column.map(({ id }) => kindOf(id))).size - 1,
      );
    }
  },
);

test("in a narrow view what ranks above the middle stands above it, and all else below", () => {
  const { places } = drawn(NARROW);
  const [root, parent, middle] = ["root", "parent", "middle"].map((id) =>
    places.get(id)!,
  );
  expect(root.y).toBeGreaterThan(parent.y);
  expect(parent.y).toBeGreaterThan(middle.y);
  for (const { y } of read(places).flat()) expect(y).toBeLessThan(middle.y);
});

test.each([1, 2, 30])(
  "in a narrow view a parent stands above the middle also where %i others hang on it, and no child of the middle stands there",
  (count) => {
    const others = ids("sibling", count).map((source) => ({
      ...{ source, target: "parent", type: "is_a" },
    }));
    const children = EDGES.filter(({ source }) => source.startsWith("child"));
    const { places } = drawn(NARROW, [EDGES[0], ...children, ...others]);
    const at = (id: string) => places.get(id)!;
    expect(at("parent").y).toBeGreaterThan(at("middle").y);
    for (const { source } of children)
      expect(at(source).y).toBeLessThan(at("middle").y);
  },
);

test("in a narrow view the line to a second parent goes round the rows between, at the left", () => {
  const second = { source: "child5", target: "child0", type: "is_a" };
  const edges = [...EDGES, second];
  const { places, lines, parents } = drawn(NARROW, edges);
  expect(parents!.get("child5")).toBe("middle");
  const [from, to] = [places.get("child5")!, places.get("child0")!];
  const line = lines![edges.indexOf(second)];
  const between = ids("child", 5)
    .slice(1)
    .map((id) => places.get(id)!);
  for (const { x, y } of between) {
    const near = Array.from({ length: 99 }, (_, i) =>
      pointOn(line, from, to, (i + 1) / 100),
    ).filter((point) => Math.abs(point.y - y) < 3);
    expect(near.length).toBeGreaterThan(0);
    for (const point of near) expect(point.x).toBeLessThan(x - 5);
  }
});

test("names in a single column stand at the right and nowhere else", () => {
  const { names } = drawn(NARROW);
  expect(names!.size).toBe(21);
  for (const { side, only } of names!.values())
    expect([side, only]).toEqual(["right", true]);
});

test("the longest names decide what is narrow, not the view's width alone", () => {
  const short = dataOf(EDGES);
  const columnsIn = (nodes: GraphData["nodes"]) =>
    read(
      arrange(
        { ...short, nodes },
        "radial",
        { center: ["middle"] },
        {
          width: (text) => 7 * text.length,
          line: 16,
          view: { width: 400, height: 480 },
        },
      ).places,
    ).length;
  expect(columnsIn(short.nodes.map(({ id }) => ({ id, label: "ab" })))).toBe(2);
  expect(columnsIn(short.nodes)).toBe(1);
});

test.each([101, 400])(
  "with %i nodes around it they stand on rings, none on another",
  (count) => {
    const edges = ids("n", count).map((source) => ({
      ...{ source, target: "middle", type: "is_a" },
    }));
    const { places, apart } = drawn(WIDE, edges);
    const all = ids("n", count).map((id) => places.get(id)!);
    const quarters = new Set(all.map(({ x, y }) => `${x > 0} ${y > 0}`));
    expect(quarters.size).toBe(4);
    // Dots are drawn by how far apart nodes are taken to stand
    const nearest = Math.min(
      ...all.flatMap((a, i) =>
        all.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)),
      ),
    );
    expect(nearest).toBeGreaterThan(0.6 * apart!);
  },
);

// A lattice above the middle: a b c d and what they rank under
const ABOVE = [
  "middle>a",
  "middle>b",
  "a>c",
  "b>c",
  "b>d",
  "c>top",
  "d>e",
  "e>top",
].map((pair) => {
  const [source, target] = pair.split(">");
  return { source, target, type: "is_a" };
});

test("in a narrow view each node above the middle stands under one that it leads to, a step to its right", () => {
  const { places, parents } = drawn(NARROW, [
    ...ABOVE,
    ...EDGES.filter(({ target }) => target === "middle"),
  ]);
  const at = (id: string) => places.get(id)!;
  const above = ["a", "b", "c", "d", "e", "top"];
  for (const id of above.slice(0, -1)) {
    const over = parents!.get(id)!;
    expect(ABOVE).toContainEqual({ source: id, target: over, type: "is_a" });
    expect(at(over).y).toBeGreaterThan(at(id).y);
    expect(at(id).x).toBeGreaterThan(at(over).x + 5);
  }
  // In line are those under the same one only: others would read as a chain
  const rows = above.sort((a, b) => at(b).y - at(a).y);
  rows.slice(1).forEach((id, i) => {
    if (at(id).x === at(rows[i]).x)
      expect(parents!.get(id)).toBe(parents!.get(rows[i]));
  });
  expect(at("middle").x).toBe(at("top").x);
});

test("in a narrow view a single chain above the middle is straight", () => {
  const { places } = drawn(NARROW);
  const line = ["root", "parent", "middle"].map((id) => places.get(id)!.x);
  expect(line).toEqual([0, 0, 0]);
});

// Of so many neighbours these have a long name
const withLong = (count: number) =>
  arrange(
    {
      nodes: dataOf(EDGES).nodes.map(({ id }, i) => ({
        id,
        label: i > 2 && i < 3 + count ? "A name that is too long there" : id,
      })),
      edges: EDGES,
    },
    "radial",
    { center: ["middle"] },
    {
      width: (text) => 7 * text.length,
      line: 16,
      view: { width: 480, height: 720 },
    },
  );

test("two columns become one where they would cut more than seven of ten names", () => {
  // Of 18
  expect(read(withLong(12).places).length).toBe(2);
  expect(read(withLong(13).places).length).toBe(1);
});

test("two columns stay where only the ends of long chains lie beyond the view, and become one where most does", () => {
  const chains = ids("chain", 6).flatMap((id) =>
    Array.from({ length: 5 }, (_, i) => ({
      source: `${id}-${i}`,
      target: i === 0 ? "middle" : `${id}-${i - 1}`,
      type: "is_a",
    })),
  );
  const nodes = dataOf(chains).nodes.map(({ id }) => ({ id, label: "ab" }));
  const isLeft = (width: number) => {
    const { places } = arrange(
      { nodes, edges: chains },
      "radial",
      { center: ["middle"] },
      {
        width: (text) => 7 * text.length,
        line: 16,
        view: { width, height: 720 },
      },
    );
    return [...places.values()].some(({ x }) => x < 0);
  };
  expect([820, NARROW].map(isLeft)).toEqual([true, false]);
});

// So many neighbours below a root with a name of so many letters: how far that is from the top of a small view, in pixels
const topOf = (count: number, long: number) => {
  const edges = [
    { source: "middle", target: "root", type: "is_a" },
    ...ids("child", count).map((source) => ({
      ...{ source, target: "middle", type: "is_a" },
    })),
  ];
  const nodes = dataOf(edges).nodes.map(({ id }) => ({
    id,
    label: id === "root" ? "x".repeat(long) : "A name that is too long",
  }));
  const { places } = arrange(
    { nodes, edges },
    "radial",
    { center: ["middle"] },
    {
      width: (text) => 6 * text.length,
      line: 16,
      view: { width: NARROW, height: 480 },
      letters: 0.85,
    },
  );
  const [high, low] = ["root", `child${count - 1}`].map(
    (id) => places.get(id)!.y,
  );
  // In the middle of the view, smaller where it would come nearer than 30 pixels to the edge
  return (480 - Math.min(420, high - low)) / 2;
};

test("in a narrow view of many rows the first name stands below the buttons if it is so wide that it would run under them", () => {
  // They end 40 pixels below the top, and a name is less than 16 high
  expect(topOf(20, 43)).toBeGreaterThan(48);
  expect(topOf(20, 10)).toBeLessThan(48);
});

test("the names of nodes on which others hang are counted among those that two columns cut", () => {
  const edges = [
    "a>middle",
    "b>middle",
    "c>middle",
    "b1>b",
    "c1>c",
    "c2>c",
  ].map((pair) => {
    const [source, target] = pair.split(">");
    return { source, target, type: "is_a" };
  });
  const isLeft = (label: string) => {
    const nodes = dataOf(edges).nodes.map(({ id }) => ({ id, label }));
    const { places } = arrange(
      { nodes, edges },
      "radial",
      { center: ["middle"] },
      {
        width: (text) => 6 * text.length,
        line: 16,
        view: { width: NARROW, height: 480 },
      },
    );
    return [...places.values()].some(({ x }) => x < 0);
  };
  expect(isLeft("short")).toBe(true);
  expect(isLeft("A name so long that two lines cut it as well as one")).toBe(
    false,
  );
});

// Where rows are close, dots of neighbouring rows stand side by side: a line up from one may lead to either side
test.each([20, 68, 97])(
  "in one column with %i neighbours each line along the tree goes over to its other node between its ends",
  (count) => {
    const edges = [
      { source: "middle", target: "parent", type: "is_a" },
      { source: "parent", target: "root", type: "is_a" },
      ...ids("child", count).map((source) => ({
        ...{ source, target: "middle", type: "is_a" },
      })),
    ];
    const { places, lines } = drawn(NARROW, edges, 480);
    edges.forEach(({ source, target }, edge) => {
      const line = lines![edge];
      if (!("along" in line)) throw new Error(`${source} is not on the tree`);
      expect(line.from).toBeGreaterThanOrEqual(0);
      expect(line.to).toBeGreaterThan(line.from);
      expect(line.to).toBeLessThanOrEqual(1);
      const ends = [source, target].map((id) => places.get(id)!);
      [0, 1].forEach((share) => {
        const { x, y } = pointOn(line, ends[0], ends[1], share);
        expect(x).toBeCloseTo(ends[share].x);
        expect(y).toBeCloseTo(ends[share].y);
      });
    });
  },
);
