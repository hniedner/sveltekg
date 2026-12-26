// Records from outside are read once, and guarded: one that throws costs itself and is told, one that answers otherwise
// later is as it was first read, and every callback still gets the application's own object.
import { cleanup, fireEvent, render, waitFor } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { onceAt, throwsAt } from "../../test/odd-records.ts";
import StateViewHost from "../../test/StateViewHost.svelte";
import {
  findNodes,
  GraphSearch,
  GraphView,
  type DataIssue,
  type GraphEdge,
  type GraphNode,
  type GraphViewProps,
  type LayoutFunction,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES = [
  { id: "a", label: "Heart", type: "organ" },
  { id: "b", label: "Aorta", type: "vessel" },
];
const EDGE = { source: "a", target: "b", label: "feeds", type: "part_of" };
const ODD = { id: "c", label: "Lung", type: "organ" };

const summary = () =>
  document.querySelector("summary")?.textContent.trim() ?? "no text";

/** What is shown and told of two good nodes, one good edge and one odd record, at first or in an update */
async function shown(
  nodes: GraphNode[],
  edges: GraphEdge[],
  when: "first" | "in an update",
) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  const good = { nodes: NODES, edges: [EDGE], label: "Anatomy", ondataissue };
  expect(() => {
    if (when === "first") render(GraphView, { ...good, nodes, edges });
  }).not.toThrow();
  if (when !== "first") {
    const { rerender } = render(GraphView, good);
    await expect(rerender({ nodes, edges })).resolves.not.toThrow();
  }
  flushSync();
  await tick();
  return { told: ondataissue.mock.calls.map(([issue]) => issue) };
}

const WHEN = ["first", "in an update"] as const;
const each = <Of>(all: readonly Of[]) =>
  all.flatMap((of) => WHEN.map((when) => [of, when] as const));

test.each(each(["id", "label", "type"]))(
  "a node whose %s throws is left out and told with the application's own object, %s",
  async (field, when) => {
    const odd = throwsAt(ODD, field);
    const { told } = await shown([odd, ...NODES], [EDGE], when);
    expect(summary()).toBe("Graph as text: 2 nodes, 1 edge");
    expect(told).toHaveLength(1);
    expect(told[0].kind).toBe("unusable-node");
    expect((told[0] as { node: unknown }).node).toBe(odd);
  },
);

test.each(each(["source", "target", "label", "type"]))(
  "an edge whose %s throws is left out and told with the application's own object, %s",
  async (field, when) => {
    const odd = throwsAt(EDGE, field);
    const { told } = await shown(NODES, [odd, EDGE], when);
    expect(summary()).toBe("Graph as text: 2 nodes, 1 edge");
    expect(told).toHaveLength(1);
    expect(told[0].kind).toBe("unusable-edge");
    expect((told[0] as { edge: unknown }).edge).toBe(odd);
  },
);

test.each(["id", "label", "type"])(
  "the search passes over a node whose %s throws",
  async (field) => {
    const nodes = [throwsAt(ODD, field), ...NODES];
    expect(() => findNodes(nodes, "a")).not.toThrow();
    expect(findNodes(nodes, "a").matches).toEqual([NODES[1], NODES[0]]);
    const { container } = render(GraphSearch, {
      nodes,
      onchoose: () => undefined,
    });
    await fireEvent.input(container.querySelector("input")!, {
      target: { value: "a" },
    });
    expect(container.querySelectorAll("[role=option]")).toHaveLength(2);
  },
);

const STYLE = {
  nodeTypes: { organ: { color: "#111111" }, vessel: { color: "#222222" } },
  edgeTypes: { part_of: { color: "#333333" } },
};
const AGAIN = { ...STYLE, node: { size: 11 } };

/** What the drawing and the open text have, after other styles and a selection have come */
async function laterOf(nodes: GraphNode[], edges: GraphEdge[]) {
  const drawn = await drawnGraph({
    ...{ nodes, edges, graphStyle: STYLE },
    onnodeclick: () => undefined,
  });
  const details = document.querySelector("details")!;
  details.open = true;
  await fireEvent(details, new Event("toggle"));
  await drawn.change({ graphStyle: AGAIN, selected: ["a"] });
  const { nodes: ofNodes, edges: ofEdges } = drawn.styled();
  return {
    summary: summary(),
    colors: [...ofNodes, ...ofEdges].map(({ color }) => color),
    text: details.textContent.replace(/\s+/g, " "),
  };
}

const LATER: [string, () => unknown][] = [
  [
    "throws",
    () => {
      throw new Error("gone");
    },
  ],
  ["answers otherwise", () => "zz"],
];
const FIELDS = [
  ...["id", "label", "type"].map((field) => ["node", field] as const),
  ...["source", "target", "label", "type"].map(
    (field) => ["edge", field] as const,
  ),
];

test.each(
  FIELDS.flatMap(([of, field]) =>
    LATER.map(([then, later]) => [of, field, then, later] as const),
  ),
)(
  "where the %s's %s answers once and then %s, the graph is as it first said",
  async (of, field, _, later) => {
    const nodes = NODES.map((node, i) =>
      of === "node" && i === 0 ? onceAt(node, field, later) : node,
    );
    const edges = [of === "edge" ? onceAt(EDGE, field, later) : EDGE];
    const plain = await laterOf(NODES, [EDGE]);
    cleanup();
    vi.restoreAllMocks();
    await expect(laterOf(nodes, edges)).resolves.toEqual(plain);
  },
);

test("a label that is changed in place in the application's state shows the new one", async () => {
  const { component } = render(StateViewHost);
  await waitFor(() =>
    expect(document.querySelector(".skg-item")?.textContent).toContain("Heart"),
  );
  (component as unknown as { relabel(label: string): void }).relabel("Liver");
  flushSync();
  await tick();
  expect(document.querySelector(".skg-item")!.textContent).toContain("Liver");
});

// What a spread or a copy of a record would not have: its getters are of its class, as is what it keeps to itself
class Record_ {
  readonly #fields: Readonly<Record<string, unknown>>;
  constructor(fields: Readonly<Record<string, unknown>>) {
    this.#fields = fields;
  }
  get id() {
    return this.#fields.id as string;
  }
  get label() {
    return this.#fields.label as string;
  }
  get type() {
    return this.#fields.type as string;
  }
  get source() {
    return this.#fields.source as string;
  }
  get target() {
    return this.#fields.target as string;
  }
}

test("every callback gets the application's own object", async () => {
  const [a, b, twin] = [NODES[0], NODES[1], NODES[0]].map(
    (node) => new Record_(node),
  );
  const [edge, dangling] = [EDGE, { ...EDGE, target: "gone" }].map(
    (one) => new Record_(one),
  );
  const own = new Set<unknown>([a, b, twin, edge, dangling]);
  const heard = new Map<string, unknown[]>();
  const hears = (by: string, ...what: unknown[]) =>
    void heard.set(by, [...(heard.get(by) ?? []), ...what]);
  const nodes = [a, b, twin] as GraphNode[];
  const edges = [edge, dangling] as GraphEdge[];
  const layout: LayoutFunction = (data) => {
    hears("layout", ...data.nodes, ...data.edges);
    return new Map(data.nodes.map(({ id }, i) => [id, { x: 100 * i, y: 0 }]));
  };
  const props: Partial<GraphViewProps> = {
    ...{ nodes, edges, layout },
    showNode: (node) => (hears("showNode", node), true),
    showEdge: (one) => (hears("showEdge", one), true),
    nodeStyle: (node) => (hears("nodeStyle", node), { color: "no colour" }),
    edgeStyle(one) {
      hears("edgeStyle", one);
      throw new Error("none");
    },
    ondataissue(issue) {
      if ("node" in issue) hears("ondataissue node", issue.node);
      if ("edge" in issue) hears("ondataissue edge", issue.edge);
      if ("of" in issue) hears("ondataissue of", issue.of);
    },
    onnodeclick: (node) => hears("onnodeclick", node),
    onnodedblclick: (node) => hears("onnodedblclick", node),
    onnodecontextmenu: (node) => hears("onnodecontextmenu", node),
    onedgecontextmenu: (one) => hears("onedgecontextmenu", one),
    oncurrent: (node) => hears("oncurrent", node),
    onnodepoint: (node) => hears("onnodepoint", node),
  };
  const drawn = await drawnGraph(props);
  const events = drawn.events();
  const press = () => new MouseEvent("mousedown", { cancelable: true });
  events.onPress({ node: a }, press(), false);
  events.onClick(press());
  events.onPress({ node: a }, press(), false);
  events.onDouble(press(), () => undefined);
  events.onPress({ edge: edge }, press(), false);
  events.onMenu({ edge: edge }, press());
  events.onPress({ node: a }, press(), false);
  events.onMenu({ node: a }, press());
  drawn.point(a);
  await waitFor(() =>
    expect(document.querySelector("button.skg-current")).not.toBeNull(),
  );
  document.querySelector<HTMLElement>("button.skg-current")!.focus();
  const { container } = render(GraphSearch, {
    nodes,
    onchoose: (node: GraphNode) => hears("onchoose", node),
  });
  const field = container.querySelector("input")!;
  await fireEvent.input(field, { target: { value: "hea" } });
  await fireEvent.keyDown(field, { key: "Enter" });
  hears("findNodes", ...findNodes(nodes, "a").matches);

  expect([...heard.keys()].sort()).toEqual(
    [
      ...["edgeStyle", "findNodes", "layout", "nodeStyle", "onchoose"],
      ...["oncurrent", "ondataissue edge", "ondataissue node"],
      ...["ondataissue of", "onedgecontextmenu", "onnodeclick"],
      ...["onnodecontextmenu", "onnodedblclick", "onnodepoint"],
      ...["showEdge", "showNode"],
    ].sort(),
  );
  // Each by itself, for equal copies would pass any comparison of what they hold
  const others = [...heard].filter(([, got]) =>
    got.some((one) => !own.has(one)),
  );
  expect(others.map(([by]) => by)).toEqual([]);
});
