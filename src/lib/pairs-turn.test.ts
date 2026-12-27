// The ground under the drawing changes while the graph is there: the page's scheme, or a token. What has a colour for
// each ground takes the other one at once, and nothing else happens.
import { cleanup } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  DARK,
  LIGHT,
  pairGraph,
  type Ground,
  type Props,
} from "../../test/pair-stage.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Side = "light" | "dark" | "both";
const COLORS = {
  node: ["#1d4ed8", "#93c5fd"],
  edge: ["#7c2d12", "#fdba74"],
  selected: ["#b91c1c", "#fca5a5"],
} as const;
// The style with pairs, or with one of their sides alone as plain colours
const styleOf = (side: Side) => {
  const of = ([light, dark]: readonly [string, string]) =>
    side === "both" ? { light, dark } : side === "light" ? light : dark;
  return styleWith({
    node: { color: of(COLORS.node), borderColor: of(COLORS.edge) },
    edge: { color: of(COLORS.edge) },
    states: { node: { selected: { color: of(COLORS.selected) } } },
  });
};

const AT = { a: { x: 0, y: 0 }, b: { x: 400, y: 0 }, c: { x: 0, y: 300 } };
const NODES = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Aorta" },
  { id: "c", label: "Lung" },
];
const graphOn = (side: Side, ground: Ground, props: Props = {}) =>
  pairGraph(
    AT,
    {
      nodes: NODES,
      edges: [{ source: "a", target: "b" }],
      graphStyle: styleOf(side),
      labels: "pills",
      selected: ["c"],
      ...props,
    },
    ground,
  );
type Graph = Awaited<ReturnType<typeof graphOn>>;

const drawnColours = (graph: Graph) => ({
  nodes: graph.nodes("color"),
  borders: graph.nodes("borderColor"),
  hovered: graph.nodes("borderColor", { pointed: true }),
  muted: graph.nodes("color", { muted: true }),
  edges: graph.edges(),
  mutedEdges: graph.edges({ muted: true }),
});

// What a graph that was written for that ground alone has, and the pills under its names
async function written(side: "light" | "dark", ground: Ground) {
  const graph = await graphOn(side, ground);
  graph.fills();
  graph.sigma.refresh();
  const all = { drawn: drawnColours(graph), pills: graph.fills() };
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  return all;
}

test.each([
  ["light", "dark", LIGHT, DARK],
  ["dark", "light", DARK, LIGHT],
] as const)(
  "from a %s ground to a %s one nodes, edges, states, pills and the overview map change at once",
  async (_, to, before, after) => {
    const fresh = await written(to, after);
    const graph = await graphOn("both", before);
    graph.fills();
    await graph.turn(after);
    const fills = graph.fills();
    expect(drawnColours(graph)).toEqual(fresh.drawn);
    // The pills, and the dots of the map, which have the nodes' colours
    const dots = [fresh.drawn.nodes.a, fresh.drawn.nodes.c];
    expect(fills).toEqual(expect.arrayContaining([...fresh.pills, ...dots]));
  },
);

test("with another ground there is no layout, no node moves, no callback is asked again and nothing is told again", async () => {
  const at = new Map(Object.entries(AT));
  const layout = vi.fn(() => at);
  const [nodeStyle, edgeStyle] = [vi.fn(), vi.fn()];
  const [onlayout, ondataissue] = [vi.fn(), vi.fn()];
  const graph = await graphOn("both", LIGHT, {
    layout,
    nodeStyle,
    edgeStyle,
    onlayout,
    ondataissue,
    edges: [
      { source: "a", target: "b" },
      { source: "a", target: "gone" },
    ],
  });
  const counted = () =>
    [layout, nodeStyle, edgeStyle, onlayout, ondataissue].map(
      ({ mock }) => mock.calls.length,
    );
  const [counts, spots, glides] = [counted(), graph.spots(), graph.glides()];
  // Each was asked or told once at least, so that another time would show
  expect(Math.min(...counts)).toBeGreaterThan(0);
  expect(graph.nodes("color").a).toBe(COLORS.node[0]);
  await graph.turn(DARK);
  expect(graph.nodes("color").a).toBe(COLORS.node[1]);
  expect(counted()).toEqual(counts);
  expect(graph.spots()).toEqual(spots);
  expect(graph.glides()).toBe(glides);
});
