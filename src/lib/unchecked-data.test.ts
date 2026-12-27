// Data that nobody has checked, as from JSON: one odd record, number or answer costs itself, is told, and leaves the rest
// of the graph as it is. Without WebGL2 the text says what is drawn.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { graph } from "../../test/graphs.ts";
import { LONGEST } from "../../test/long-texts.ts";
import { findNodes } from "./find.ts";
import GraphLegend from "./GraphLegend.svelte";
import GraphSearch from "./GraphSearch.svelte";
import GraphView from "./GraphView.svelte";
import { Requests } from "./layout/request.ts";
import { layOut } from "./layout/layout.ts";
import { namingOf } from "./layout/naming.ts";
import { toGraph } from "./graph.ts";
import { readGraph } from "./names/graph.ts";
import { Placing } from "./names/place.ts";
import { phasesOf } from "./names/swell.ts";
import { own } from "./own.ts";
import { optionsOf } from "./stage.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";
import { resolveStyles } from "./style.ts";
import type {
  DataIssue,
  GraphEdge,
  GraphNode,
  LayoutFunction,
} from "./types.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// One letter longer than an id or a type, or a type or label of an edge, can be
const TOO_LONG = "x".repeat(LONGEST + 1);
// Texts are made of these that are just as long
const AS_LIST = [TOO_LONG.slice(0, 8_000), TOO_LONG.slice(0, 8_383)];
const AS_OBJECT = { toString: () => TOO_LONG };

// What JSON can say and no text can be made of
const TEXTLESS = JSON.parse('{"toString":1,"valueOf":1}') as string;
const GOOD = {
  nodes: [
    { id: "a", label: "Heart" },
    { id: "b", label: "Aorta" },
  ],
  edges: [{ source: "a", target: "b", type: "part_of" }],
};

async function shown(nodes: unknown[], edges: unknown[], more: object = {}) {
  const ondataissue = vi.fn<(issue: DataIssue) => void>();
  render(GraphView, {
    ...{ nodes: nodes as GraphNode[], edges: edges as GraphEdge[] },
    ...{ label: "Anatomy", ondataissue },
    ...more,
  });
  const summary = await screen.findByText(/^Graph as text: /);
  return {
    summary: summary.textContent.trim(),
    told: ondataissue.mock.calls.map(([issue]) => issue),
  };
}

test.each<[string, unknown]>([
  ["null", null],
  ["a text", "c"],
  ["one without an id", { label: "Valve" }],
  ["one whose id has no text", { id: TEXTLESS, label: "Valve" }],
  ["one whose label has no text", { id: "c", label: TEXTLESS }],
  ["one whose type has no text", { id: "c", label: "Valve", type: TEXTLESS }],
  ["one whose id has 16,384 characters", { id: TOO_LONG, label: "Valve" }],
  ["one whose type has 16,384 characters", { id: "c", type: TOO_LONG }],
  ["one whose type is a list of such a text", { id: "c", type: AS_LIST }],
  ["one whose type is an object of such a text", { id: "c", type: AS_OBJECT }],
])("of the nodes %s is left out and told", async (_, node) => {
  const { summary, told } = await shown([node, ...GOOD.nodes], GOOD.edges);
  expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(told).toEqual([{ kind: "unusable-node", node }]);
});

test.each<[string, unknown]>([
  ["null", null],
  ["one whose source has no text", { source: TEXTLESS, target: "a" }],
  ["one whose target has no text", { source: "a", target: TEXTLESS }],
  ["one whose label has no text", { ...GOOD.edges[0], label: TEXTLESS }],
  ["one whose type has no text", { ...GOOD.edges[0], type: TEXTLESS }],
  [
    "one whose label has 16,384 characters",
    { ...GOOD.edges[0], label: TOO_LONG },
  ],
  [
    "one whose type has 16,384 characters",
    { ...GOOD.edges[0], type: TOO_LONG },
  ],
  [
    "one whose label is a list of such a text",
    { ...GOOD.edges[0], label: AS_LIST },
  ],
  [
    "one whose type is an object of such a text",
    { ...GOOD.edges[0], type: AS_OBJECT },
  ],
])("of the edges %s is left out and told", async (_, edge) => {
  const { summary, told } = await shown(GOOD.nodes, [edge, ...GOOD.edges]);
  expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(told).toEqual([{ kind: "unusable-edge", edge }]);
});

test.each(["source", "target"])(
  "an edge whose %s has 16,384 characters is told as dangling",
  async (end) => {
    const edge = { ...GOOD.edges[0], [end]: TOO_LONG };
    const { summary, told } = await shown(GOOD.nodes, [edge, ...GOOD.edges]);
    expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
    expect(told).toEqual([{ kind: "dangling-edge", edge }]);
  },
);

test("an id, a type and an edge's type and label of 16,383 characters are used", async () => {
  const longest = TOO_LONG.slice(1);
  const nodes = [{ id: longest, label: "Valve", type: longest }, ...GOOD.nodes];
  const edges = [{ source: longest, target: "a", type: longest }];
  const { summary, told } = await shown(nodes, [
    ...edges,
    { source: "a", target: "b", label: longest },
  ]);
  expect(summary).toBe("Graph as text: 3 nodes, 2 edges");
  expect(told).toEqual([]);
});

test.each(["type", "label"])(
  "two edges whose %ss of 16,383 characters differ at the last one stand as two relations",
  async (field) => {
    const to = (target: string, last: string) => ({
      ...{ source: "a", target },
      [field]: `${TOO_LONG.slice(2)}${last}`,
    });
    await shown(
      [...GOOD.nodes, { id: "c", label: "Lung" }],
      [to("b", "1"), to("c", "2")],
    );
    await fireEvent.click(screen.getByText(/^Graph as text/));
    expect(document.querySelectorAll(".skg-item:first-child li")).toHaveLength(
      2,
    );
  },
);

test("two types of nodes of 16,383 characters that differ at the last one are two", async () => {
  const [one, other] = ["1", "2"].map((last) => TOO_LONG.slice(2) + last);
  await shown(
    [
      { id: "a", label: "Heart", type: one },
      { id: "b", label: "Aorta", type: other },
    ],
    [],
    { typeLabels: { node: { [one]: "Organ", [other]: "Vessel" } } },
  );
  await fireEvent.click(screen.getByText(/^Graph as text/));
  const titles = [...document.querySelectorAll(".skg-item > bdi")];
  expect(titles.map((title) => title.textContent.trim())).toEqual([
    "Heart, Organ",
    "Aorta, Vessel",
  ]);
});

test("a node's label of a million letters does not leave it out", async () => {
  const label = "x".repeat(1_000_000);
  const { summary, told } = await shown(
    [{ id: "c", label }, ...GOOD.nodes],
    GOOD.edges,
  );
  expect(summary).toBe("Graph as text: 3 nodes, 1 edge");
  expect(told).toEqual([]);
});

test.each(["id", "type"])(
  "the search does not find a node whose %s has 16,384 characters",
  async (field) => {
    const nodes = [
      { id: "c", label: "Heart valve", [field]: TOO_LONG },
      { id: "a", label: "Heart" },
    ] as GraphNode[];
    render(GraphSearch, { nodes, onchoose: () => undefined });
    await fireEvent.input(screen.getByRole("combobox"), {
      target: { value: "heart" },
    });
    expect(
      screen.getAllByRole("option").map((one) => one.textContent.trim()),
    ).toEqual(["Heart"]);
  },
);

test.each(["nodeTypes", "edgeTypes"] as const)(
  "the legend has no entry for one of its %s of 16,384 characters, and one of 16,383",
  (list) => {
    render(GraphLegend, { [list]: [TOO_LONG, "organ", TOO_LONG.slice(1)] });
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  },
);

test.each(["nodeTypes", "edgeTypes"] as const)(
  "the legend has no entry for a style of its %s named with 16,384 characters",
  (list) => {
    const styles = { [TOO_LONG]: {}, organ: {} };
    render(GraphLegend, { graphStyle: { [list]: styles } });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  },
);

test("edges without ends are not drawn between nodes without ids", async () => {
  const { summary, told } = await shown(
    [{ label: "Valve" }, ...GOOD.nodes],
    [{ target: "a" }, {}, ...GOOD.edges],
  );
  expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(told.map(({ kind }) => kind)).toEqual([
    "unusable-node",
    "dangling-edge",
    "dangling-edge",
  ]);
});

test.each(["size", "borderWidth"] as const)(
  "a node's %s of more than 200 pixels is not used, and told",
  (field) => {
    const node = GOOD.nodes[0];
    const styled = (value: number) =>
      resolveStyles(GOOD, {
        nodeStyle: ({ id }) => (id === "a" ? { [field]: value } : undefined),
      });
    expect(styled(200).nodes[0][field]).toBe(200);
    for (const value of [201, 1e4, 1e308]) {
      const { nodes, issues } = styled(value);
      expect(nodes[0]).toEqual(styled(0.5).nodes[1]);
      expect(issues).toEqual([
        { kind: "unusable-style", field, value, of: node },
      ]);
    }
  },
);

test.each<[string, number]>([
  ["size", 1e-308],
  ["size", 0.001],
  ["borderWidth", 1e-308],
])(
  "a node's %s of %d pixels, which nobody could see, is not used, and told",
  (field, value) => {
    const { nodes, issues } = resolveStyles(GOOD, {
      nodeStyle: () => ({ [field]: value }),
    });
    expect(nodes).toEqual(resolveStyles(GOOD, {}).nodes);
    expect(issues).toHaveLength(2);
  },
);

test("the smallest node with the widest loop has its name placed soon", () => {
  const data = graph("a b", "a>a a>a a>b");
  const styles = resolveStyles(data, {
    graphStyle: { node: { size: 0.01 }, edge: { width: 50 } },
  });
  expect(styles.issues).toEqual([]);
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 100, y: 50 }],
  ]);
  const names = readGraph(
    toGraph(data, styles, places),
    namingOf(data),
    new Map(),
  );
  const placing = new Placing(
    names,
    { far: 0.25, whole: 1, phases: phasesOf(() => 1, 1, 2) },
    {
      ...{ width: (of: string) => 7 * of.length, height: 16, most: 200 },
      cut: (of: string) => of,
    },
    { shows: () => true },
  );
  const work = placing.to(20);
  const until = performance.now() + 3_000;
  let step = work.next();
  while (!step.done && performance.now() < until) step = work.next();
  expect(step.done).toBe(true);
}, 30_000);

test("an edge's width of more than 50 pixels is not used, and told", () => {
  const styled = (width: number) =>
    resolveStyles(GOOD, { edgeStyle: () => ({ width }) });
  expect(styled(50).edges[0].width).toBe(50);
  for (const width of [51, 1e307]) {
    expect(styled(width).edges).toEqual(resolveStyles(GOOD, {}).edges);
    expect(styled(width).issues).toHaveLength(1);
  }
});

test("a style function that throws for one node leaves that one the lower styles, and is told", () => {
  const error = new Error("no data");
  const { nodes, issues } = resolveStyles(GOOD, {
    graphStyle: { node: { color: "#123456" } },
    nodeStyle({ id }) {
      if (id === "a") throw error;
      return { color: "#abcdef" };
    },
  });
  expect(nodes.map(({ color }) => color)).toEqual(["#123456", "#abcdef"]);
  expect(issues).toEqual([{ kind: "failed-style", of: GOOD.nodes[0], error }]);
});

test("an edge's style function that throws is told, and the edge has the lower styles", () => {
  const error = new Error("no data");
  const { edges, issues } = resolveStyles(GOOD, {
    edgeStyle() {
      throw error;
    },
  });
  expect(edges).toEqual(resolveStyles(GOOD, {}).edges);
  expect(issues).toEqual([{ kind: "failed-style", of: GOOD.edges[0], error }]);
});

test("a layout function that sorts and empties what it is given changes nothing of the graph", () => {
  const data = graph("b a c", "a>b b>c");
  const before = [[...data.nodes], [...data.edges]];
  const requests = new Requests(() => undefined);
  requests.ask(
    ({ nodes, edges }) => {
      (nodes as GraphNode[]).sort((one, other) => (one.id < other.id ? -1 : 1));
      (edges as GraphEdge[]).length = 0;
      return new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
    },
    { data, before: undefined, options: {} },
  );
  expect([data.nodes, data.edges]).toEqual(before);
});

test("options that hold no null reach an own layout as the application's own object", () => {
  const given = { direction: "LR", rankSep: 40 } as const;
  expect(own(optionsOf(given))).toBe(given);
  expect(optionsOf({ ...given, center: null } as never)).toStrictEqual(given);
  expect(optionsOf(undefined)).toEqual({});
  expect(optionsOf({ ...given, direction: null } as never)).toStrictEqual({
    rankSep: 40,
  });
  const nothing = { ...given, center: undefined };
  expect(own(optionsOf(nothing))).toBe(nothing);
  const odd = { hierarchyTypes: 5, center: {}, direction: "LR", rankSep: 40 };
  expect(optionsOf(odd as never)).toStrictEqual(given);
  // One type by itself is read as a list of it is
  const one = { hierarchyTypes: "is_a" } as never;
  expect(own(optionsOf(one))).toBe(one);
});

test.each(["", 0, NaN, "sideways", "toString"])(
  "a direction of %s, as from an address, is taken for auto",
  (direction) => {
    const data = graph("a b c d", "a>b b>c b>d");
    expect(
      layOut(data, "hierarchy", { direction: direction as "auto" }),
    ).toEqual(layOut(data, "hierarchy", {}));
  },
);

test("a label that is a list is made into text a few times, however many edges its node has", async () => {
  const label = ["Heart"];
  const text = vi.spyOn(label, "toString");
  const edges = Array.from({ length: 500 }, () => ({ ...GOOD.edges[0] }));
  await shown([{ id: "a", label }, GOOD.nodes[1]], edges);
  expect(text.mock.calls.length).toBeLessThan(50);
});

test.each(["force", "hierarchy", "radial", "auto"] as const)(
  "options of null, as from a stored setting, are those by default in %s",
  (layout) => {
    const data = graph("a b c d", "a>b b>c b>d");
    const nothing = { center: null, hierarchyTypes: null, direction: null };
    expect(layOut(data, layout, optionsOf(nothing as never))).toEqual(
      layOut(data, layout, {}),
    );
  },
);

test.each([
  ...["false", {}, Promise.resolve(false)],
  // As from indexOf, a regular expression's groups, and a count
  ...[-1, Object.create(null) as object, 1, 0, Symbol("no"), 1n],
])(
  "with a showNode that answers %o nothing is shown but a sentence, and it is told",
  (answer) => {
    const ondataissue = vi.fn<(issue: DataIssue) => void>();
    const { container } = render(GraphView, {
      ...{ ...GOOD, label: "Anatomy", ondataissue },
      showNode: () => answer as unknown as boolean,
    });
    expect(container.textContent.trim()).toBe("This graph cannot be shown.");
    expect(container.innerHTML).not.toMatch(/Heart|Aorta/);
    expect(ondataissue.mock.calls.map(([issue]) => issue)).toEqual([
      { kind: "failed-filter", error: expect.any(TypeError) as Error },
    ]);
  },
);

test.each([null, undefined])(
  "without a filter, as %s, all is shown",
  (none) => {
    render(GraphView, {
      ...{ ...GOOD, label: "Anatomy" },
      ...{ showNode: none as undefined, showEdge: none as undefined },
    });
    expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
  },
);

// U+202E has all after it read from right to left
const TURNED = "ab\u202Edef\u202C";

test("in the search a name that turns the direction of reading leaves the id beside it as it is", async () => {
  const { container } = render(GraphSearch, {
    nodes: ["rl", "xy"].map((id) => ({ id, label: TURNED })),
    onchoose: () => undefined,
  });
  const field = screen.getByRole("combobox");
  field.focus();
  await fireEvent.input(field, { target: { value: "ab" } });
  const options = [...container.querySelectorAll("[role=option]")];
  expect(options).toHaveLength(2);
  expect(
    options.map((option) =>
      [...option.querySelectorAll("bdi")].map(({ textContent }) => textContent),
    ),
  ).toEqual([
    [TURNED, "rl"],
    [TURNED, "xy"],
  ]);
});

test("a chosen node whose name shows nothing leaves its id in the field", async () => {
  render(GraphSearch, {
    nodes: [{ id: "x3", label: "\u200B" }],
    onchoose: () => undefined,
  });
  const field = screen.getByRole<HTMLInputElement>("combobox");
  await fireEvent.input(field, { target: { value: "x" } });
  await fireEvent.keyDown(field, { key: "Enter" });
  expect(field.value).toBe("x3");
});

test("the button on the current node says so where its name shows nothing", () => {
  expect(DEFAULT_MESSAGES.node("\u200B", "organ")).toBe(
    "Node without a label, organ",
  );
});

test("options of null reach the application's own layout as none", async () => {
  const heard: object[] = [];
  const layout: LayoutFunction = ({ nodes }, options) => {
    heard.push(options);
    return new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 0 }]));
  };
  const layoutOptions = { center: null, direction: "LR" } as never;
  await drawnGraph({ layout, layoutOptions });
  expect(heard[0]).toStrictEqual({ direction: "LR" });
});

test.each([
  ["", {}],
  [", also as a button", { onnodeclick: () => undefined }],
])(
  "in the text a relation or a name that turns the direction of reading keeps that to itself%s",
  async (_, more) => {
    await shown(
      [{ id: "a", label: TURNED }, GOOD.nodes[1]],
      [{ ...GOOD.edges[0], label: TURNED }],
      more,
    );
    const isolated = [...document.querySelectorAll("details bdi")].map(
      ({ textContent }) => textContent,
    );
    expect(isolated.filter((text) => text.includes(TURNED)).length).toBe(3);
  },
);

test("names that look the same have their ids beside them in the search, and one that shows nothing is its id", async () => {
  const { container } = render(GraphSearch, {
    nodes: [
      { id: "x1", label: "Anna" },
      { id: "x2", label: "Anna\u200B" },
      { id: "x3", label: "\u200B \u2060" },
      // In the middle, and of the sorts that are no spaces and no controls
      { id: "x4", label: "An\u200Bna" },
      { id: "x5", label: "An\u034Fna\u3164" },
      { id: "x6", label: "Ann" },
      // A sign of a verse is seen, though it is of the same sort as those that are not
      { id: "x7", label: "\u06DD" },
    ],
    onchoose: () => undefined,
  });
  await fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "x" },
  });
  const texts = [...container.querySelectorAll("[role=option]")].map(
    ({ textContent }) => textContent.replace(/\s+/g, " ").trim(),
  );
  expect(texts).toEqual([
    "Anna (x1)",
    "Anna\u200B (x2)",
    "x3",
    "An\u200Bna (x4)",
    "An\u034Fna\u3164 (x5)",
    "Ann",
    "\u06DD",
  ]);
});

test("the search passes over records that are no nodes", () => {
  const odd = [null, { id: "c", label: TEXTLESS }, ...GOOD.nodes];
  const { matches } = findNodes(odd as GraphNode[], "a");
  expect(matches.map(({ id }) => id)).toEqual(["b", "a"]);
});

test("a name that shows nothing is said to be missing in the text", async () => {
  await shown([{ id: "a", label: "\u200B" }, GOOD.nodes[1]], GOOD.edges);
  const entry = document.querySelector<HTMLElement>(".skg-item")!;
  expect(within(entry).getByText(/Node without a label/)).toBeTruthy();
});

test("a node without a name is called by the words for its type at its edges too, however long the type is", async () => {
  const type = "organ".repeat(100);
  await shown([{ id: "a", label: "", type }, GOOD.nodes[1]], GOOD.edges, {
    typeLabels: { node: { [type]: "Organ" } },
  });
  await fireEvent.click(screen.getByText(/^Graph as text/));
  const [link] = document.querySelectorAll(".skg-item:last-child .skg-link");
  expect(link.textContent.trim()).toBe("Node without a label, Organ");
});

test("the button for a node's menu is not named by a whole text", async () => {
  await shown(
    [{ id: "a", label: "Lymph node ".repeat(100) }, GOOD.nodes[1]],
    GOOD.edges,
    { onnodecontextmenu: () => undefined },
  );
  const [menu] = screen.getAllByRole("button", { name: /^Actions for Lymph/ });
  expect(menu.getAttribute("aria-label")!.length).toBeLessThan(300);
});
