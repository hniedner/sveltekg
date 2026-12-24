// A graph that grows while its nodes and edges come in another order, as from a server that is asked anew: the picture is
// that of the growth in the old order.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import type { LayoutName } from "./layout.ts";
import { Positions } from "./positions.ts";
import { UNSEEN } from "./seen.ts";
import { asBefore, type State } from "./state.ts";

const reversed = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: [...nodes].reverse(),
  edges: [...edges].reverse(),
});
const plus = (data: GraphData, ids: string, edges = ""): GraphData => {
  const more = graph(ids, edges);
  return {
    nodes: [...data.nodes, ...more.nodes],
    edges: [...data.edges, ...more.edges],
  };
};
const NARROW = { width: 390, height: 480 };
const named = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: nodes.map(({ id }) => ({
    id,
    label: `${id} with a name that is long`,
  })),
  edges,
});

// The places after each of these, one after the other
function through(
  steps: readonly GraphData[],
  layout: LayoutName,
  options: LayoutOptions,
  view = UNSEEN.view,
) {
  const positions = new Positions();
  positions.seen = () => ({ ...UNSEEN, view });
  return steps.map((data) => {
    positions.update(data, layout, options);
    positions.settle(true);
    return new Map(data.nodes.map(({ id }) => [id, positions.of(id)!]));
  });
}

const LEAVES = graph("r a b c d", "a>r b>r c>r d>r");

test.each<[string, LayoutOptions]>([
  ["one below the other", { direction: "BT" }],
  ["side by side", { direction: "RL" }],
])(
  "leaves that stood %s are read in the same order when the nodes come in another and one is new",
  (_, options) => {
    const readIn = (data: GraphData) => {
      const last = through([LEAVES, data], "hierarchy", options)[1];
      return [..."abcd"].sort((a, b) => last.get(b)!.y - last.get(a)!.y);
    };
    expect(readIn(LEAVES)).toEqual([..."abcd"]);
    expect(readIn(plus(reversed(LEAVES), "e", "e>r"))).toEqual([..."abcd"]);
    expect(readIn(plus(reversed(LEAVES), "alone"))).toEqual([..."abcd"]);
  },
);

// Families, a leaf of another relation, one with two parents, and islands of the same size
const MANY = named(
  graph(
    "r a b c d a1 a2 a3 both p1 p2 x x1 x2 y y1 y2 s t",
    "a>r b>r c>r d>r a1>a a2>a a3>a both>a both>b p1>r:part p2>r:part x1>x x2>x y1>y y2>y",
  ),
);
const WAYS: [string, LayoutName, LayoutOptions, typeof NARROW?][] = [
  ["hierarchy BT", "hierarchy", { direction: "BT" }],
  ["hierarchy RL", "hierarchy", { direction: "RL" }],
  ["hierarchy in one column", "hierarchy", {}, NARROW],
  ["radial", "radial", { center: ["r"] }],
  ["radial in one column", "radial", { center: ["r"] }, NARROW],
];

test.each(WAYS)(
  "%s: a graph that grows is drawn as if its data had come in the order of the last picture",
  (_, layout, options, view) => {
    const first = (data: GraphData) => plus(data, "n1 n2", "n1>a n2>a");
    const second = (data: GraphData) => plus(first(data), "n3", "n3>a");
    const kept = through(
      [MANY, first(MANY), second(MANY)],
      layout,
      options,
      view,
    );
    const mixed = through(
      [MANY, first(reversed(MANY)), second(reversed(MANY))],
      layout,
      options,
      view,
    );
    for (const step of [0, 1, 2])
      expect(Object.fromEntries(mixed[step])).toEqual(
        Object.fromEntries(kept[step]),
      );
    // The same graph in another order moves nothing, nor does what comes after it
    const between = through(
      [MANY, reversed(MANY), first(reversed(MANY))],
      layout,
      options,
      view,
    );
    expect(Object.fromEntries(between[2])).toEqual(Object.fromEntries(kept[1]));
  },
);

test("data in the order of the last picture are laid out as they are, also with edges that come several times", () => {
  const twice = graph("r a b", "a>r b>r a>r b>r b>a");
  const grown = plus(twice, "c", "c>r a>r");
  const last = { active: "hierarchy", data: twice } as State;
  expect(asBefore(last, grown)).toBe(grown);
  const { edges } = asBefore(last, { ...grown, edges: reversed(twice).edges });
  expect(edges).toEqual(twice.edges);
});

test("what is new stays where it is listed, and those around it take the order they had", () => {
  const last = { active: "hierarchy", data: graph("a b c d") } as State;
  const idsOf = ({ nodes }: GraphData) => nodes.map(({ id }) => id);
  expect(idsOf(asBefore(last, graph("d new c other b a")))).toEqual(
    "a new b other c d".split(" "),
  );
  // Also where the nodes alone come in another order
  expect(idsOf(asBefore(last, graph("d c b a")))).toEqual([..."abcd"]);
});

test("a force layout takes its data as they come", () => {
  const last = { active: "force", data: LEAVES } as State;
  const now = reversed(LEAVES);
  expect(asBefore(last, now)).toBe(now);
});

test("of two edges between the same nodes each keeps its place by its type", () => {
  const typed = (types: string): GraphData => ({
    ...graph("a b"),
    edges: [...types].map((type) => ({ source: "a", target: "b", type })),
  });
  const last = { active: "hierarchy", data: typed("xy") } as State;
  expect(asBefore(last, typed("yx")).edges).toEqual(typed("xy").edges);
});

test("the same data in another order are put into that of the picture once, not at each later change of the drawing", () => {
  let reads = 0;
  const { nodes, edges } = reversed(plus(LEAVES, "e", "e>r"));
  const counted: GraphData = {
    nodes,
    get edges() {
      reads += 1;
      return edges;
    },
  };
  const positions = new Positions();
  positions.update(LEAVES, "hierarchy", {});
  const { positions: places } = positions.update(counted, "hierarchy", {});
  reads = 0;
  expect(positions.update(counted, "hierarchy", {}).positions).toBe(places);
  expect(reads).toBe(0);
});
