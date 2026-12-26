// One long text that many records share, as a type that an application looks up for them: the input is small, and so are
// what is written of it and the time it takes. What is cut is only what is written.
import { fireEvent, render, waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import type { GraphData } from "./data.ts";
import { toGraph } from "./graph.ts";
import {
  GraphLegend,
  GraphSearch,
  GraphView,
  type GraphEdge,
  type GraphLayout,
  type GraphNode,
  type GraphViewProps,
} from "./index.ts";
import { Positions } from "./layout/positions.ts";
import { resolveStyles } from "./style.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MILLION = 1_000_000;
// Where each record has a copy of its own made of it, a million letters are more than a test's memory holds
const COPIED = 200_000;
const long = (letter: string, length = MILLION) => letter.repeat(length);

/** The letters of the page: of its texts and of what its attributes say */
function letters(root: Node): number {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ALL);
  let sum = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node instanceof Element)
      for (const { value } of node.attributes) sum += value.length;
    else sum += node.nodeValue!.length;
  }
  return sum;
}

/** `count` nodes in a ring */
const ring = (
  count: number,
  node: Partial<GraphNode> = {},
  edge: Partial<GraphEdge> = {},
): GraphData => ({
  nodes: Array.from({ length: count }, (_, i) => ({
    ...{ id: `n${i}`, label: `Node ${i}` },
    ...node,
  })),
  edges: Array.from({ length: count }, (_, i) => ({
    ...{ source: `n${i}`, target: `n${(i + 1) % count}` },
    ...edge,
  })),
});

const listening = {
  onnodeclick: () => undefined,
  onnodecontextmenu: () => undefined,
};
const shown = (data: GraphData, more: Partial<GraphViewProps> = {}) =>
  render(GraphView, { ...data, label: "Anatomy", ...listening, ...more });

test.each<[string, () => GraphData, Partial<GraphViewProps>?]>([
  ["the type of all edges", () => ring(1000, {}, { type: long("t") })],
  [
    "the type of all nodes but one",
    () => {
      const data = ring(1000, { type: long("t", COPIED) });
      const [first, ...rest] = data.nodes;
      return { ...data, nodes: [{ ...first, type: "organ" }, ...rest] };
    },
  ],
  ["the label of all edges", () => ring(1000, {}, { label: long("r") })],
  ["the label of all nodes", () => ring(1000, { label: long("n") })],
  [
    "the words for a type of all edges",
    () => ring(1000, {}, { type: "is_a" }),
    { typeLabels: { edge: { is_a: long("w") } } },
  ],
])(
  "where %s is one long text, the page of 1,000 records stays small",
  (_, data, more) => {
    const { container } = shown(data(), more);
    expect(container.querySelectorAll(".skg-item")).toHaveLength(1000);
    // Each of 1,000 entries has its name, of 1,000 letters at most, and its relations and names, of 200
    expect(letters(container)).toBeLessThan(3_000_000);
  },
  60_000,
);

const CUT = (letter: string) => new RegExp(`^${letter}{1,199}…$`);
const NAME = `${long("n", 1000)}…`;

/** Of two nodes and the edge between them: what the text says, each place by itself */
function said(
  first: Partial<GraphNode>,
  edge: Partial<GraphEdge>,
  more: Partial<GraphViewProps> = {},
) {
  const nodes = [
    { id: "a", label: "Heart", ...first },
    { id: "b", label: "Aorta", type: "vessel" },
  ];
  const data = { nodes, edges: [{ source: "a", target: "b", ...edge }] };
  const { container } = shown(data, more);
  const all = (css: string) => [...container.querySelectorAll(css)];
  const texts = (css: string) =>
    all(css).map(({ textContent }) => textContent.trim());
  const names = (css: string) =>
    all(css).map((one) => one.getAttribute("aria-label")!);
  return {
    titles: texts(".skg-name"),
    entries: texts(".skg-item > bdi:first-child"),
    links: texts(".skg-item .skg-link"),
    headings: texts(".skg-item li > bdi"),
    groups: names(".skg-item [role=group]"),
    actions: names(".skg-actions"),
  };
}

test.each<[string, Partial<GraphEdge>]>([
  ["type", { type: long("t") }],
  ["label", { label: long("t") }],
])(
  "an edge's long %s stands as a relation and as a group's name with 200 letters, the last an ellipsis",
  (_, edge) => {
    const { headings, groups } = said({}, edge);
    expect(headings).toEqual([
      expect.stringMatching(/^t{1,199}…:$/),
      expect.stringMatching(/^t{1,199}…, from:$/),
    ]);
    expect(groups).toEqual(headings);
  },
);

test("a node's long name stands with its first 1,000 letters in its entry, and with 200 at an edge and at its button", () => {
  const { titles, links, actions } = said(
    { label: long("n"), type: "organ" },
    {},
  );
  expect(titles[0]).toBe(`${NAME}, organ`);
  expect(links[1]).toMatch(CUT("n"));
  expect(actions[0]).toMatch(/^Actions for n{1,199}…$/);
});

test("a node's long type stands with 200 letters in its entry, at an edge and at its button", () => {
  const { titles, links, actions } = said(
    { label: "", type: long("t") },
    { label: "to" },
  );
  expect(titles[0]).toMatch(/^Node without a label, t{1,199}…$/);
  expect(links[1].length).toBeLessThanOrEqual(200);
  expect(links[1]).toMatch(/…$/);
  expect(actions[0]).toBe(`Actions for ${links[1]}`);
});

test("where a name is no button, a selected node's long name stands with its first 1,000 letters too", () => {
  const { entries } = said(
    { label: long("n") },
    {},
    { onnodeclick: undefined, selected: ["a"] },
  );
  expect(entries[0]).toBe(`${NAME}, vessel, selected`);
});

test("a name of 1,000 letters in its entry and a relation of 200 are written whole", () => {
  const { titles, headings } = said(
    { label: long("n", 1000), type: "organ" },
    { type: long("t", 200) },
  );
  expect(titles[0]).toBe(`${long("n", 1000)}, organ`);
  expect(headings[0]).toBe(`${long("t", 200)}:`);
});

test("the legend writes a long type without words with 200 letters", () => {
  const { container } = render(GraphLegend, {
    nodeTypes: [long("t")],
    edgeTypes: [long("e")],
  });
  const written = [...container.querySelectorAll(".skg-entry")].map((entry) =>
    entry.textContent.trim(),
  );
  expect(written).toEqual([
    expect.stringMatching(CUT("t")),
    expect.stringMatching(CUT("e")),
  ]);
});

test.each<[string, GraphNode, string, string]>([
  ["label", { id: "a", label: long("n") }, "nn", NAME],
  ["id, without a label,", { id: long("n"), label: "" }, "nn", NAME],
  [
    "label of 1,000 letters",
    { id: "a", label: long("n", 1000) },
    "nn",
    long("n", 1000),
  ],
])(
  "a match's %s is written in the search with at most its first 1,000 letters",
  async (_, node, query, written) => {
    const { container } = render(GraphSearch, {
      nodes: [node],
      onchoose: () => undefined,
    });
    await fireEvent.input(container.querySelector("input")!, {
      target: { value: query },
    });
    const [option] = container.querySelectorAll("[role=option]");
    expect(option.textContent.trim()).toBe(written);
  },
);

// Alike in all that is written of them
const [ONE, OTHER] = [`${long("t", 300)}1`, `${long("t", 300)}2`];
const OF_TWO: GraphData = {
  nodes: [
    { id: "a", label: "Heart", type: ONE },
    { id: "b", label: "Aorta", type: OTHER },
    { id: "c", label: "Lung", type: ONE },
  ],
  edges: [
    { source: "a", target: "b", type: ONE },
    { source: "a", target: "c", type: OTHER },
  ],
};
const colored = (first: string, second: string) => ({
  [ONE]: { color: first },
  [OTHER]: { color: second },
});
const GRAPH_STYLE = {
  nodeTypes: colored("#111111", "#222222"),
  edgeTypes: colored("#333333", "#444444"),
};

test("types that differ only after letter 200 have each its own style, words and group in the text", async () => {
  const drawn = await drawnGraph({
    ...OF_TWO,
    graphStyle: GRAPH_STYLE,
    typeLabels: { node: { [OTHER]: "Vessel" }, edge: { [OTHER]: "Holds" } },
  });
  const { nodes, edges } = drawn.styled();
  expect(nodes.map(({ color }) => color)).toEqual([
    "#111111",
    "#222222",
    "#111111",
  ]);
  expect(edges.map(({ color }) => color)).toEqual(["#333333", "#444444"]);
  document.querySelector("details")!.open = true;
  await fireEvent(document.querySelector("details")!, new Event("toggle"));
  await waitFor(() =>
    expect(document.querySelectorAll(".skg-item")).toHaveLength(3),
  );
  const [heart, aorta] = document.querySelectorAll(".skg-item");
  expect(heart.querySelectorAll("li")).toHaveLength(2);
  expect(heart.querySelectorAll("li")[1].textContent).toContain("Holds:");
  expect(aorta.firstElementChild!.textContent).toContain("Vessel");
});

test("types that differ only after letter 200 have each its own legend entry, and ontoggle hears the whole type", async () => {
  const ontoggle = vi.fn();
  const { container } = render(GraphLegend, {
    graphStyle: GRAPH_STYLE,
    typeLabels: { edge: { [OTHER]: "Holds" } },
    hidden: { node: [OTHER] },
    ontoggle,
  });
  const entries = [...container.querySelectorAll("button")];
  expect(entries).toHaveLength(4);
  expect(entries.map((one) => one.getAttribute("aria-pressed"))).toEqual([
    "true",
    "false",
    "true",
    "true",
  ]);
  expect(entries[3].textContent.trim()).toBe("Holds");
  for (const entry of entries) await fireEvent.click(entry);
  expect(ontoggle.mock.calls.map(([entry]) => entry as object)).toEqual([
    { kind: "node", type: ONE },
    { kind: "node", type: OTHER },
    { kind: "edge", type: ONE },
    { kind: "edge", type: OTHER },
  ]);
});

// So many records make a text of their own each, where it is done, in a time far over the margin, and fit in memory
const RECORDS = 200;
type Texts = Record<"hub" | "type" | "label", string>;
const SHORT: Texts = { hub: "hub", type: "is_a", label: "part" };

// Fresh strings for each graph, so that none is known from the last
const LONG: Record<keyof Texts, () => Texts> = {
  hub: () => ({ ...SHORT, hub: long("ī") }),
  type: () => ({ ...SHORT, type: long("ţ") }),
  label: () => ({ ...SHORT, label: long("ř") }),
};

/** A tree of two ranks under one node, to which all edges of the first lead, with these texts */
function tree({ hub, type, label }: Texts): GraphData {
  const half = RECORDS / 2;
  const leaf = (i: number) => `n${i}`;
  return {
    nodes: [
      { id: hub, label: "Hub" },
      ...Array.from({ length: RECORDS }, (_, i) => ({
        ...{ id: leaf(i), label: `Node ${i}`, type },
      })),
    ],
    edges: Array.from({ length: RECORDS }, (_, i) => ({
      source: leaf(i),
      target: i < half ? hub : leaf(i - half),
      ...{ type, label },
    })),
  };
}

const timeOf = (act: () => void): number => {
  const from = performance.now();
  act();
  return performance.now() - from;
};

/** `prepare` answers with what is timed, and is not timed itself */
/** How long it takes with one long text, and how long it may: twice what it takes with short ones, and some */
function times(
  field: keyof Texts,
  prepare: (data: GraphData, texts: Texts) => () => void,
): [took: number, most: number] {
  const timed = (texts: Texts) => timeOf(prepare(tree(texts), texts));
  timed(SHORT);
  const short = timed(SHORT);
  return [timed(LONG[field]()), 2 * short + 60];
}

const LAYOUTS: GraphLayout[] = [
  "force",
  "hierarchy",
  "radial",
  "concentric",
  "grid",
];
const options = ({ type }: Texts) => ({ hierarchyTypes: [type] });
const FIELDS = ["hub", "type", "label"] as const;
const each = <Of>(all: readonly Of[]) =>
  all.flatMap((of) => FIELDS.map((field) => [of, field] as const));

test.each(each(LAYOUTS))(
  "the layout %s takes no longer where the %s is one long text",
  (layout, field) => {
    const [took, most] = times(field, (data, texts) => () => {
      new Positions().update(data, layout, options(texts));
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

test.each(FIELDS)(
  "what is drawn is made no slower where the %s is one long text",
  (field) => {
    const [took, most] = times(field, (data) => {
      const places = new Map(
        data.nodes.map(({ id }, i) => [id, { x: i, y: i }]),
      );
      return () => void toGraph(data, resolveStyles(data, {}), places);
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

const anew = ({ nodes, edges }: GraphData): GraphData => ({
  nodes: nodes.map((node) => ({ ...node })).reverse(),
  edges: edges.map((edge) => ({ ...edge })).reverse(),
});

test.each(each<GraphLayout>(["force", "hierarchy"]))(
  "the same data in new objects are taken up no slower in %s where the %s is one long text",
  (layout, field) => {
    const [took, most] = times(field, (data, texts) => {
      const positions = new Positions();
      positions.update(data, layout, options(texts));
      const again = anew(data);
      return () => void positions.update(again, layout, options(texts));
    });
    expect(took).toBeLessThan(most);
  },
  60_000,
);

const MANY = Array.from({ length: RECORDS }, (_, i) => i);

// Of each, so many issues whose words would hold the long text
const ISSUES: [string, () => Partial<GraphViewProps> & GraphData][] = [
  [
    "edges to a node that is not there",
    () => {
      const source = long("i");
      return {
        nodes: [{ id: "a", label: "Heart" }],
        edges: MANY.map(() => ({ source, target: "a" })),
      };
    },
  ],
  [
    "nodes with one id",
    () => {
      const id = long("i");
      return { nodes: MANY.map(() => ({ id, label: "Heart" })), edges: [] };
    },
  ],
  [
    "styles that answer one text for a colour",
    () => {
      const color = long("c");
      return { ...ring(RECORDS), nodeStyle: () => ({ color }) };
    },
  ],
];

test.each(ISSUES)(
  "what is warned of %s, where nobody listens, is small",
  async (_, props) => {
    let written = 0;
    const warn = vi
      .spyOn(console, "warn")
      .mockImplementation((words: string) => void (written += words.length));
    render(GraphView, { ...props(), label: "Anatomy" });
    await waitFor(() =>
      expect(warn.mock.calls.length).toBeGreaterThanOrEqual(1),
    );
    expect(written).toBeLessThan(100_000);
  },
  60_000,
);
