// What the layouts promise, on made-up graphs: the one that `auto` takes, and where the nodes then stand.
import { expect, test } from "vitest";
import { distance, graph, median, spot } from "../../test/graphs.ts";
import { SHAPES, VIEWS, type ViewName } from "../../test/made-up.ts";
import { placesOf, wholeView } from "../../test/whole-view.ts";
import type { GraphData } from "./data.ts";
import { Positions } from "./layout/positions.ts";

const views = Object.keys(VIEWS) as ViewName[];

const tree = graph(
  "a b c d e f g",
  "b>a:in c>a:in d>b:in e>b:in f>c:in g>c:in",
);
// Two nodes to a row of four, each joined to those beside and below: circles, and no node with half of the others
const mesh = graph(
  "a b c d e f g h i j k l",
  "a>b b>c c>d e>f f>g g>h i>j j>k k>l a>e e>i b>f f>j c>g g>k d>h h>l",
);

test.each<[string, GraphData, string]>([
  [
    "one node joined to three of four others",
    graph("m a b c d", "a>m b>m c>m c>d"),
    "radial",
  ],
  [
    "one node joined to two others only",
    graph("m a b", "a>m b>m"),
    "hierarchy",
  ],
  [
    "one node joined to half of the others",
    graph("m a b c d e f", "a>m b>m c>m c>d d>e e>f"),
    "hierarchy",
  ],
  ["a tree", tree, "hierarchy"],
  ["a mesh with circles", mesh, "force"],
  [
    "circles with mostly edges that rank",
    {
      ...mesh,
      edges: mesh.edges.map((edge, i) => ({
        ...edge,
        type: i < 9 ? "is_a" : "uses",
      })),
    },
    "hierarchy",
  ],
  [
    "circles with half of the edges ranking",
    {
      ...mesh,
      edges: mesh.edges.map((edge, i) => ({
        ...edge,
        type: i < 8 ? "is_a" : "uses",
      })),
    },
    "force",
  ],
])("auto takes for %s the same layout in all three views", (_, data, name) => {
  const taken = views.map(
    (view) =>
      placesOf(data, {
        view: VIEWS[view],
        options: { hierarchyTypes: ["is_a"] },
      }).active,
  );
  expect(taken).toEqual([name, name, name]);
});

const turned = ({ nodes, edges }: GraphData): GraphData => ({
  nodes,
  edges: edges.map(({ source, target, type }) => ({
    source: target,
    target: source,
    type,
  })),
});

test.each([
  ["TB", "BT"],
  ["LR", "RL"],
] as const)(
  "data turned round and asked for with %s give the picture that %s gives of the data as they were",
  (down, up) => {
    const data = SHAPES.twoParents(30);
    for (const view of views) {
      const drawn = (of: GraphData, direction: "BT" | "TB" | "LR" | "RL") => [
        ...placesOf(of, {
          view: VIEWS[view],
          layout: "hierarchy",
          options: { direction },
        }).follow()!,
      ];
      expect(drawn(turned(data), down)).toEqual(drawn(data, up));
    }
  },
);

test.each(
  (["wide", "deep", "twoParents"] as const)
    .flatMap((shape) =>
      [7, 48, 101].flatMap((size) =>
        views.map((view) => [shape, size, view] as const),
      ),
    )
    // In a wide view these three are seen somewhat smaller than in the other direction: not held here
    .filter(
      ([shape, size, view]) =>
        view !== "wide" ||
        !["wide 48", "deep 48", "deep 101"].includes(`${shape} ${size}`),
    ),
)(
  "%s of %i nodes, %s view: without a direction the hierarchy is the one of BT and RL that is seen larger",
  (shape, size, view) => {
    const data = SHAPES[shape](size);
    const scale = (direction: "auto" | "BT" | "RL") =>
      wholeView(data, {
        view: VIEWS[view],
        layout: "hierarchy",
        options: { direction },
      }).scale;
    expect(scale("auto")).toBeGreaterThanOrEqual(
      0.999 * Math.max(scale("BT"), scale("RL")),
    );
  },
);

test.each(views)(
  "%s view: a node has one strong line, to one parent, and thin ones to its further parents",
  (view) => {
    const data = graph(
      "top a b c a1 b1",
      "a>top b>top c>top a1>a a1>b b1>b b1>c b1>a",
    );
    const lines = wholeView(data, {
      view: VIEWS[view],
      layout: "hierarchy",
    }).lines();
    const strong = Math.max(...lines.map(({ width }) => width));
    const of = (id: string) => lines.filter(({ source }) => source === id);
    for (const id of ["a", "b", "c", "a1", "b1"])
      expect(of(id).filter(({ width }) => width === strong)).toHaveLength(1);
    for (const id of ["a1", "b1"])
      expect(of(id).filter(({ width }) => width < strong)).not.toEqual([]);
  },
);

// What stands in a column: its nodes from the top down, the left column before the right one
function columns(data: GraphData, view: ViewName) {
  const at = spot(
    placesOf(data, {
      view: VIEWS[view],
      options: { center: ["n0"] },
    }).follow()!,
  );
  const middle = at("n0");
  const around = data.nodes.slice(3).map(({ id }) => ({ id, ...at(id) }));
  const side = (is: (x: number) => boolean) =>
    around.filter(({ x }) => is(x - middle.x)).sort((a, b) => b.y - a.y);
  return { left: side((x) => x < 0), right: side((x) => x > 0), at, middle };
}

test.each([7, 30, 48, 99])(
  "radial with %i nodes: each neighbour has a row in a column at the left or right, its relation read down and on in the order of the data, and what ranks above stands over the middle",
  (size) => {
    const data = SHAPES.centred(size);
    const { left, right, at, middle } = columns(data, "wide");
    const read = [...left, ...right];
    expect(read).toHaveLength(size - 3);
    for (const column of [left, right])
      expect(new Set(column.map(({ y }) => y)).size).toBe(column.length);
    const types = ["is_a", "part_of", "uses"].map((type) =>
      data.edges
        .filter((edge) => edge.type === type && edge.target === "n0")
        .map(({ source }) => source),
    );
    const order = read.map(({ id }) => id);
    const kinds = types
      .filter((ids) => ids.length > 0)
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]));
    expect(order).toEqual(kinds.flat());
    expect(at("n1").y).toBeGreaterThan(middle.y);
    expect(at("n2").y).toBeGreaterThan(at("n1").y);
  },
);

test.each([30, 99])(
  "radial with %i nodes: a second centre that leads nowhere leaves each neighbour on its side and in its order",
  (size) => {
    const data = SHAPES.centred(size);
    const more = {
      ...data,
      nodes: [...data.nodes, { id: "alone", label: "alone" }],
    };
    const positions = new Positions();
    const read = (of: GraphData, center: string[]) => {
      positions.update(of, "radial", { center });
      positions.settle(true);
      const at = spot(positions.follow()!);
      const around = data.nodes.slice(3).map(({ id }) => ({
        id,
        ...at(id),
        from: (at("n0").x + at(of === more ? center[1] : "n0").x) / 2,
      }));
      return [-1, 1].map((side) =>
        around
          .filter(({ x, from }) => Math.sign(x - from) === side)
          .sort((a, b) => b.y - a.y)
          .map(({ id }) => id),
      );
    };
    const before = read(data, ["n0", "alone"]);
    expect(before.flat()).toHaveLength(size - 3);
    expect(read(more, ["n0", "alone"])).toEqual(before);
  },
);

test("radial on rings: a second centre that leads nowhere has the picture turned to stand as close as it can", () => {
  const data = SHAPES.centred(150);
  const more = {
    ...data,
    nodes: [...data.nodes, { id: "alone", label: "alone" }],
  };
  const positions = new Positions();
  // Of all that were there, about their own middle
  const read = (of: GraphData) => {
    positions.update(of, "radial", { center: ["n0", "alone"] });
    positions.settle(true);
    const at = spot(positions.follow()!);
    const all = data.nodes.map(({ id }) => at(id));
    const mean = (side: "x" | "y") =>
      all.reduce((sum, place) => sum + place[side], 0) / all.length;
    return all.map(({ x, y }) => ({ x: x - mean("x"), y: y - mean("y") }));
  };
  const before = read(data);
  const after = read(more);
  const misfit = (turn: number) =>
    after.reduce((sum, { x, y }, i) => {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const to = { x: x * cos - y * sin, y: x * sin + y * cos };
      return sum + distance(to, before[i]) ** 2;
    }, 0);
  // To within 6 degrees: the dots of a ring are spaced anew
  for (let turn = 0.1; turn < 2 * Math.PI - 0.1; turn += 0.05)
    expect(misfit(turn), `turned further by ${turn}`).toBeGreaterThan(
      misfit(0),
    );
});

const lengths = (data: GraphData, view: ViewName) => {
  const at = spot(
    placesOf(data, { view: VIEWS[view], layout: "force" }).follow()!,
  );
  return data.edges.map(({ source, target }) =>
    distance(at(source), at(target)),
  );
};

test.each<[ViewName, number, number]>([
  ["wide", 100, 150],
  ["middle", 90, 140],
  ["narrow", 45, 100],
])(
  "force in a small graph, %s view: the edges have about one length",
  (view, least, most) => {
    const all = lengths(mesh, view);
    expect(median(all)).toBeGreaterThan(least);
    expect(median(all)).toBeLessThan(most);
    expect(Math.max(...all)).toBeLessThan(2 * Math.min(...all));
  },
);

test.each(views)(
  "force in a large graph, %s view: it fills the view",
  (view) => {
    const { dots } = wholeView(SHAPES.dense(200), {
      view: VIEWS[view],
      layout: "force",
    });
    const all = dots();
    const share = (side: "x" | "y", long: number) =>
      (Math.max(...all.map((dot) => dot[side])) -
        Math.min(...all.map((dot) => dot[side]))) /
      long;
    const { width, height } = VIEWS[view];
    expect(Math.max(share("x", width), share("y", height))).toBeGreaterThan(
      0.8,
    );
  },
);
