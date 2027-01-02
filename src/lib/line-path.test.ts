// The way of a line that the application chooses: `path` in the style of edges. Its lines are reckoned as they are drawn;
// that the graphics card has them there too is site/browser/line-shader.spec.ts.
import { beforeAll, expect, test } from "vitest";
import {
  behind,
  headroom,
  laid,
  sides,
  type Scene,
} from "../../test/box-ranks.ts";
import { placeOn, pointsOf } from "./edge-line.ts";
import { facing } from "./facing.ts";
import { putNode } from "./graph.ts";
import { fetched } from "./layout/loaded.ts";
import type {
  EdgeStyle,
  GraphEdge,
  GraphStyle,
  LayoutFunction,
  SomeOf,
} from "./types.ts";

beforeAll(async () => {
  await fetched("hierarchy");
  await fetched("force");
  await fetched("radial");
});

type At = Readonly<Record<string, readonly [number, number]>>;
const WIDE = { width: 1140, height: 780 };

const at =
  (places: At): LayoutFunction =>
  () =>
    new Map(Object.entries(places).map(([id, [x, y]]) => [id, { x, y }]));

// Nodes where they are put, as boxes or dots; each "a b" is an edge from a to b, "a b:type" one of a type
function scene(
  places: At,
  edges: string,
  edge: SomeOf<EdgeStyle>,
  {
    type = "box",
    edgeTypes = {},
  }: { type?: string; edgeTypes?: NonNullable<GraphStyle["edgeTypes"]> } = {},
): Scene {
  return {
    data: {
      nodes: Object.keys(places).map((id) => ({
        id,
        label: `Meadow ${id}`,
        type,
      })),
      edges: edges.split(", ").map((each): GraphEdge => {
        const [source, target, kind] = each.split(/[ :]/);
        return { source, target, ...(kind && { type: kind }) };
      }),
    },
    graphStyle: { nodeTypes: { box: { box: {} } }, edge, edgeTypes },
    options: {},
    layout: at(places),
    view: WIDE,
  };
}

const all = (one: readonly string[]) => [...new Set(one)];

// Three columns, each in the middle of what hangs on it, as an application lays them out by the sizes of its boxes
const columns: LayoutFunction = ({ nodes }, _, { sizeOf }) => {
  const places = new Map<string, { x: number; y: number }>();
  const groups = nodes.filter(({ type }) => type === "group");
  const [wide, mid] = [
    sizeOf("m").width,
    Math.max(...groups.map(({ id }) => sizeOf(id).width)),
  ];
  let y = 0;
  for (const { id } of groups) {
    const own = nodes.filter((node) => node.id.startsWith(`${id} `));
    const from = y;
    for (const one of own) {
      const { width, height } = sizeOf(one.id);
      places.set(one.id, {
        x: wide + 70 + mid + 70 + width / 2,
        y: -(y + height / 2),
      });
      y += height + 6;
    }
    places.set(id, {
      x: wide + 70 + sizeOf(id).width / 2,
      y: -(from + y - 6) / 2,
    });
    y += 12;
  }
  places.set("m", { x: wide / 2, y: -y / 2 });
  return places;
};

const GROUPS = [1, 6, 1, 1, 1, 4, 2, 4, 1, 2, 1];
const inColumns = (edge: SomeOf<EdgeStyle>): Scene => ({
  data: {
    nodes: [
      { id: "m", label: "Lantern by the harbour", type: "one" },
      ...GROUPS.flatMap((count, i) => [
        {
          id: `g${i}`,
          label: `grows near ${"orchard ".repeat(1 + (i % 3))}`,
          type: "group",
        },
        ...Array.from({ length: count }, (_, k) => ({
          ...{ id: `g${i} ${k}`, type: "one" },
          label: `Windmill ${"of the valley ".repeat(k % 3)}${k}`,
        })),
      ]),
    ],
    edges: GROUPS.flatMap((count, i) => [
      { source: "m", target: `g${i}` },
      ...Array.from({ length: count }, (_, k) => ({
        source: `g${i}`,
        target: `g${i} ${k}`,
      })),
    ]),
  },
  graphStyle: {
    nodeTypes: { one: { box: {} }, group: { box: { maxWidth: 240 } } },
    edge,
  },
  options: {},
  layout: columns,
  view: WIDE,
});

test("with a layout of the application's own, level lines leave a box at the middle of its side and come to that of the next", () => {
  const drawn = laid(inColumns({ path: "horizontal" }));
  expect(all(sides(drawn))).toEqual(["right > left"]);
  expect(behind(drawn)).toEqual([]);
  expect(Math.min(...headroom(drawn))).toBeGreaterThan(15);
  // Which straight ones do not
  expect(sides(laid(inColumns({})))).toContain("elsewhere > elsewhere");
});

const PAIR = { a: [0, 0], b: [300, 120] } as const;

test.each([
  ["to the right", [300, 120], "right > left"],
  ["to the left", [-300, 120], "left > right"],
] as const)(
  "a level line leaves at the side that faces the other box: %s",
  (_, b, both) => {
    const drawn = laid(scene({ a: [0, 0], b }, "a b", { path: "horizontal" }));
    expect(sides(drawn)).toEqual([both]);
  },
);

test("an upright line leaves below or above, in the middle, and comes in at the other side", () => {
  for (const y of [-300, 300]) {
    const { lines, boxes } = laid(
      scene({ a: [0, 0], b: [90, y] }, "a b", { path: "vertical" }),
    );
    const [{ through }] = lines;
    const box = boxes.get("a")!;
    // Straight up or down until it is out of its box, and again before the other
    const out = through.find((place) => Math.abs(place.y) > box.high)!;
    expect(out.x).toBeCloseTo(0);
    const into = through.findLast((place) => Math.abs(y - place.y) > box.high)!;
    expect(into.x).toBeCloseTo(90);
  }
});

test.each(["hierarchy", "force", "radial", "grid"] as const)(
  "what is said of the way goes before that of the layout `%s`, and nothing said leaves that",
  (layout) => {
    const shown = { ...inColumns({}), layout };
    const ways = (edge: SomeOf<EdgeStyle>) =>
      laid({ ...shown, graphStyle: { ...shown.graphStyle, edge } }).lines.map(
        ({ edge: { path, ranks } }) =>
          path === "ranks" ? `${path} ${ranks!.along}` : path,
      );
    expect(all(ways({ path: "straight" }))).toEqual(["line"]);
    expect(all(ways({ path: "curved" }))).toEqual(["curved"]);
    expect(all(ways({ path: "horizontal" }))).toEqual(["ranks x"]);
    expect(all(ways({ path: "vertical" }))).toEqual(["ranks y"]);
    expect(ways({ path: undefined })).toEqual(ways({}));
  },
);

test("`curved: true` is the same as `path` of that name, and `path` counts where both are said", () => {
  const pathOf = (edge: SomeOf<EdgeStyle>) =>
    laid(scene(PAIR, "a b", edge)).lines[0].edge.path;
  expect(pathOf({ curved: true })).toBe("curved");
  expect(pathOf({ curved: true, path: "straight" })).toBe("line");
  expect(pathOf({ curved: false, path: "curved" })).toBe("curved");
});

// How far the lines of two pictures are apart where that is most
function apart(a: readonly number[], b: readonly number[]) {
  let most = 0;
  for (let i = 0; i < a.length; i += 2)
    most = Math.max(most, Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1]));
  return most;
}

// The line at even parts of its way
const shaped = (drawn: ReturnType<typeof laid>) => {
  const key = drawn.graph.edges()[0];
  const [from, to] = drawn.graph
    .extremities(key)
    .map((id) => drawn.graph.getNodeAttributes(id));
  const points = pointsOf(from, to, drawn.graph.getEdgeAttributes(key));
  const long = (i: number) =>
    Math.hypot(points[i] - points[i - 2], points[i + 1] - points[i - 1]);
  let whole = 0;
  for (let i = 2; i < points.length; i += 2) whole += long(i);
  return Array.from({ length: 21 }, (_, n) => {
    let left = (n / 20) * whole;
    for (let i = 2; i < points.length; i += 2) {
      const one = long(i);
      if (left <= one + 1e-9) {
        const share = one === 0 ? 0 : left / one;
        return [0, 1].map(
          (k) =>
            points[i - 2 + k] + (points[i + k] - points[i - 2 + k]) * share,
        );
      }
      left -= one;
    }
    return points.slice(-2);
  }).flat();
};

test.each([
  ["boxes", "horizontal", "box"],
  ["boxes", "vertical", "box"],
  ["dots", "horizontal", "dot"],
  ["dots", "vertical", "dot"],
] as const)(
  "dragged past the other of two %s a %s line goes along without a leap, and is straight where neither side faces the other",
  (_, path, type) => {
    const drawn = laid(
      scene({ a: [0, 0], b: [300, 120] }, "a b", { path }, { type }),
    );
    const key = drawn.graph.findNode((_id, { node }) => node.id === "b")!;
    const place = (step: number) =>
      path === "horizontal" ? { x: step, y: 130 } : { x: 130, y: step };
    const seen = (step: number) => {
      putNode(drawn.graph, key, place(step));
      return shaped(drawn);
    };
    const to = Array.from({ length: 601 }, (_step, i) => 300 - i);
    const first = to.map(seen);
    first.slice(1).forEach((line, i) => {
      expect(apart(line, first[i]), `at ${to[i]}`).toBeLessThan(8);
    });
    // The same on the way back: it depends on where they stand alone
    const back = [...to].reverse().map(seen).reverse();
    expect(back).toEqual(first);
    // Exactly over each other
    const { x, y } = place(0);
    const over = first[300];
    for (let i = 0; i < over.length; i += 2)
      expect(Math.abs(over[i] * y - over[i + 1] * x) / 130).toBeLessThan(0.01);
  },
);

test("two lines between the same nodes stay beside each other, also where they are straight", () => {
  for (const b of [
    [300, 120],
    [40, 200],
    [0, 200],
    [-300, 120],
  ] as const) {
    const { lines } = laid(
      scene(
        { a: [0, 0], b },
        "a b:one, b a:two",
        { path: "horizontal" },
        { edgeTypes: { one: {}, two: {} } },
      ),
    );
    const middles = lines.map(({ through }) => {
      const points = through.flatMap(({ x, y }) => [x, y]);
      const half = Math.floor(points.length / 4) * 2;
      return [points[half], points[half + 1]];
    });
    const [[ax, ay], [bx, by]] = middles;
    expect(Math.hypot(ax - bx, ay - by)).toBeGreaterThan(3);
  }
});

// Of which one is said and the other is as the layout has it, or another way
test.each([
  ["horizontal", "LR", undefined],
  ["horizontal", "RL", undefined],
  ["vertical", "TB", undefined],
  ["vertical", "BT", undefined],
  ["horizontal", "TB", undefined],
  ["vertical", "LR", undefined],
  ["horizontal", "TB", "vertical"],
  ["horizontal", "LR", "vertical"],
] as const)(
  "a %s line stays beside that of a hierarchy, direction %s, between the same boxes, whichever way each leads and wherever one is dragged, the other one: %s",
  (path, direction, other) => {
    for (const edges of ["a b:one, a b:two", "a b:one, b a:two"])
      for (const chosen of ["one", "two"])
        for (const ids of ["a b", "b a"]) {
          const [first, second] = ids.split(" ");
          const given = scene(
            { [first]: [0, 0], [second]: [0, 0] },
            edges,
            {},
            {
              edgeTypes: {
                ...{ one: { path: other }, two: { path: other } },
                [chosen]: { path },
              },
            },
          );
          const { graph } = laid({
            ...given,
            layout: "hierarchy",
            options: { direction },
          });
          const [from, to] = graph.nodes();
          const middles = () =>
            graph.edges().map((key) => {
              const [a, b] = graph
                .extremities(key)
                .map((id) => graph.getNodeAttributes(id));
              return placeOn(graph.getEdgeAttributes(key), a, b, 0.5);
            });
          const apartBy = () => {
            const [a, b] = middles();
            return Math.hypot(a.x - b.x, a.y - b.y);
          };
          expect(apartBy()).toBeGreaterThan(2);
          // To each side of the other
          const { x, y } = graph.getNodeAttributes(from);
          for (const [dx, dy] of [
            [400, 300],
            [-400, 300],
            [400, -300],
            [-400, -300],
          ]) {
            putNode(graph, to, { x: x + dx, y: y + dy });
            expect(apartBy()).toBeGreaterThan(2);
          }
        }
  },
);

test("how much of a line is in the box at its end goes with the box as it is dragged, and a loop has nothing of it", () => {
  const near = { a: [0, 0], b: [60, 0] } as const;
  for (const path of ["straight", "curved", "horizontal"] as const) {
    const { graph } = laid(scene(near, "a b, b b", { path }));
    const covered = () =>
      graph.mapEdges((_, edge) => edge.covered !== undefined);
    expect(covered()).toEqual([true, false]);
    putNode(graph, graph.nodes()[1], { x: 900, y: 0 });
    expect(covered()).toEqual([false, false]);
    putNode(graph, graph.nodes()[1], { x: 60, y: 0 });
    expect(covered()).toEqual([true, false]);
  }
});

test("a line from a node to itself stays a loop", () => {
  const loopWith = (edge: SomeOf<EdgeStyle>) => {
    const { graph } = laid(scene(PAIR, "a a", edge));
    return graph.getEdgeAttributes(graph.edges()[0]);
  };
  const usual = loopWith({});
  expect(usual.loopRadius).toBeGreaterThan(0);
  for (const path of ["straight", "horizontal", "vertical"] as const) {
    const { loopRadius, path: kind, ranks } = loopWith({ path });
    expect({ loopRadius, kind, ranks }).toEqual({
      ...{ loopRadius: usual.loopRadius, kind: usual.path },
      ranks: undefined,
    });
  }
});

test("lines of other looks share a plain piece at the box that they leave, as in ranks", () => {
  const { lines } = laid(
    scene(
      { a: [0, 0], b: [300, 120], c: [300, -120] },
      "a b:one, a c:two",
      { path: "horizontal" },
      {
        edgeTypes: { one: { color: "#0000d0" }, two: { color: "#d00000" } },
      },
    ),
  );
  for (const { edge } of lines) expect(edge.shared!.source).toBeGreaterThan(0);
});

test("a chosen way is found for an edge, its type, a value of a column and the function, each before the last", () => {
  const given = scene(PAIR, "a b:one", { path: "curved" });
  const pathWith = (
    graphStyle: GraphStyle,
    edgeStyle?: Scene["edgeStyle"],
  ): string =>
    laid({
      ...given,
      graphStyle: { ...given.graphStyle, ...graphStyle },
      edgeStyle,
    }).lines[0].edge.path;
  expect(pathWith({})).toBe("curved");
  expect(pathWith({ edgeTypes: { one: { path: "straight" } } })).toBe("line");
  expect(
    pathWith({
      edgeTypes: { one: { path: "straight" } },
      edgeRules: [{ by: "type", values: { one: { path: "vertical" } } }],
    }),
  ).toBe("ranks");
  expect(
    pathWith(
      { edgeRules: [{ by: "type", values: { one: { path: "vertical" } } }] },
      () => ({ path: "straight" }),
    ),
  ).toBe("line");
});

test("`path` for all edges counts also where a type says `curved`", () => {
  const given = scene(
    PAIR,
    "a b:one",
    { path: "straight" },
    { edgeTypes: { one: { curved: true } } },
  );
  expect(laid(given).lines[0].edge.path).toBe("line");
});

test("what a line between two dots on almost one point is told is a number", () => {
  const ends = [0, 5e-324, 1e-320, 1e-12, 1e-9, 1e-8, 3e-8, -1e-8, 1];
  const isNumber = (value: unknown): boolean =>
    typeof value === "object" && value !== null
      ? Object.values(value).every(isNumber)
      : typeof value !== "number" || Number.isFinite(value);
  const wrong: object[] = [];
  for (const along of ["x", "y"] as const)
    for (const isScaled of [false, true])
      for (const x of ends)
        for (const y of ends) {
          const node = { size: 10, isScaled };
          const told = facing(
            along,
            { x: 0, y: 0, ...node },
            { x, y, ...node },
            5,
            10,
          );
          if (!isNumber(told)) wrong.push({ along, isScaled, x, y });
        }
  expect(wrong).toEqual([]);
});
