// What GraphView shows without a drawing: jsdom has no WebGL2. The drawing itself is site/browser/graph.spec.ts.
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte";
import { mount, unmount } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import {
  GraphView,
  type DataIssue,
  type GraphEdge,
  type GraphViewMessages,
  type GraphNode,
  type GraphStyle,
} from "./index.ts";
import EffectHost from "../../test/EffectHost.svelte";
import HidingHost from "../../test/HidingHost.svelte";
import { ownButton } from "../../test/text-buttons.ts";
import { unusable } from "../../test/unusable-words.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

const nodes = [
  { id: "a", label: "Heart" },
  { id: "b", label: "Organ" },
  { id: "c", label: "Chest" },
];
const edges = [
  { source: "a", target: "b", type: "is_a" },
  { source: "a", target: "c", type: "part_of" },
];

const UNSUPPORTED = /cannot draw the graph/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The application's words for the edges in the text: what a link says of its relation is told from other text by them
const WORDS = {
  leaving: (relation: string | undefined) => `to (${relation ?? "none"})`,
  arriving: (relation: string | undefined) => `from (${relation ?? "none"})`,
};

const text = () => document.querySelector("details");
const textList = () => document.querySelector("details ul, details ol");
const entries = () => [...(textList()?.children ?? [])] as HTMLElement[];

// The first words in an entry, which are its node's
function nameOf(entry: Element): string {
  const words = document.createTreeWalker(entry, NodeFilter.SHOW_TEXT);
  while (words.nextNode()) {
    const word = words.currentNode.nodeValue!.trim();
    if (word) return word;
  }
  return "";
}

// The accessible names of the buttons in an entry, each after that of the group it is in
function buttonsOf(entry: HTMLElement): string[] {
  const names: string[] = [];
  within(entry).queryAllByRole("button", {
    name(name, button) {
      const group = button.closest("[role=group]");
      const isIn = group !== null && entry.contains(group);
      const words = isIn ? [group.getAttribute("aria-label"), name] : [name];
      return names.push(words.join(" ")) > 0;
    },
  });
  return names;
}

// Each entry's name and those of its buttons
const outline = () =>
  entries().map((entry) => [nameOf(entry), ...buttonsOf(entry)]);

const entryOf = (name: string) =>
  entries().find((entry) => nameOf(entry) === name);

// Without a drawing the text is open at first: a test of its own says so
async function openText(summary: string | RegExp): Promise<void> {
  if (!text()?.open) await fireEvent.click(screen.getByText(summary));
  await waitFor(() => expect(textList()).not.toBeNull());
}

async function closeText(): Promise<void> {
  await openText(/^Graph as text/);
  await fireEvent.click(screen.getByText(/^Graph as text/));
  await waitFor(() => expect(textList()).toBeNull());
}

test("the graph is a group with the name the application gives it", () => {
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByRole("group", { name: "Anatomy" })).toBeTruthy();
});

// jsdom has no WebGL2, so there is no drawing
test.each([
  ["without WebGL2", nodes],
  ["without nodes", []],
])('%s, controls "below" shows no buttons', (_, given) => {
  render(GraphView, {
    nodes: given,
    edges: [],
    label: "Anatomy",
    controls: "below",
  });
  expect(screen.queryByRole("button", { name: "Zoom in" })).toBeNull();
});

test.each([
  [3, 2, "Graph as text: 3 nodes, 2 edges"],
  [2, 1, "Graph as text: 2 nodes, 1 edge"],
  [1, 0, "Graph as text: 1 node, 0 edges"],
])(
  "the text alternative of %i nodes and %i edges is a details named by the counts",
  (nodeCount, edgeCount, summary) => {
    render(GraphView, {
      nodes: nodes.slice(0, nodeCount),
      edges: edges.slice(0, edgeCount),
      label: "Anatomy",
    });
    const element = screen.getByText(summary);
    expect(element.tagName).toBe("SUMMARY");
    expect(element.closest("details")).not.toBeNull();
  },
);

test("the text lists each node, and under it the edges that leave it and those that arrive, in the application's words", async () => {
  render(GraphView, {
    nodes,
    edges: [
      { source: "a", target: "b", type: "is_a" },
      { source: "a", target: "c", type: "part_of", label: "lies in" },
      { source: "b", target: "c" },
      { source: "a", target: "b", type: "is_a" },
      { source: "c", target: "c", type: "is_a" },
    ],
    label: "Anatomy",
    messages: WORDS,
  });
  await openText("Graph as text: 3 nodes, 5 edges");
  expect(outline()).toEqual([
    ["Heart", "to (is_a) Organ", "to (is_a) Organ", "to (lies in) Chest"],
    ["Organ", "to (none) Chest", "from (is_a) Heart", "from (is_a) Heart"],
    [
      "Chest",
      "to (is_a) Chest",
      "from (lies in) Heart",
      "from (none) Organ",
      "from (is_a) Chest",
    ],
  ]);
  // The heading of a group is there to read, too
  const heart = within(entryOf("Heart")!);
  expect(heart.getAllByText("to (is_a)").length).toBeGreaterThan(0);
  expect(heart.getAllByText("to (lies in)").length).toBeGreaterThan(0);
});

test("names and text count and list what is drawn: the first of two nodes with one id, and no edge without both its nodes", async () => {
  render(GraphView, {
    nodes: [
      { id: "a", label: "First" },
      { id: "a", label: "Second" },
      { id: "b", label: "Organ" },
    ],
    edges: [
      { source: "a", target: "b" },
      { source: "a", target: "missing" },
      { source: "missing", target: "b" },
    ],
    label: "Anatomy",
    messages: WORDS,
  });
  await openText("Graph as text: 2 nodes, 1 edge");
  expect(outline()).toEqual([
    ["First", "to (none) Organ"],
    ["Organ", "from (none) First"],
  ]);
});

test("new nodes and edges replace those in the open text", async () => {
  const { rerender } = render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    messages: WORDS,
  });
  await openText("Graph as text: 3 nodes, 2 edges");
  await rerender({
    nodes: [
      { id: "l", label: "Lung" },
      { id: "c", label: "Chest" },
    ],
    edges: [{ source: "l", target: "c", type: "part_of" }],
  });
  await waitFor(() =>
    expect(outline()).toEqual([
      ["Lung", "to (part_of) Chest"],
      ["Chest", "from (part_of) Lung"],
    ]),
  );
  expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
});

test("without onnodeclick a node's own entry is plain text", async () => {
  render(GraphView, { nodes, edges, label: "Anatomy", selected: ["a"] });
  await openText(/^Graph as text/);
  expect(outline().map(([name]) => name)).toEqual([
    "Heart, selected",
    "Organ",
    "Chest",
  ]);
  for (const name of ["Heart", "Organ", "Chest"])
    expect(ownButton(name)).toBeUndefined();
});

test("with onnodeclick a node's entry is a button named by its label, which hands over the application's own object", async () => {
  const onnodeclick = vi.fn();
  render(GraphView, { nodes, edges, label: "Anatomy", onnodeclick });
  await openText(/^Graph as text/);
  for (const { label } of nodes) expect(ownButton(label)).toBeDefined();
  const organ = ownButton("Organ")!;
  await fireEvent.click(organ);
  for (const held of ["shiftKey", "ctrlKey", "metaKey"])
    await fireEvent.click(organ, { [held]: true });
  expect(onnodeclick.mock.calls).toEqual([
    [nodes[1], { additive: false }],
    [nodes[1], { additive: true }],
    [nodes[1], { additive: true }],
    [nodes[1], { additive: true }],
  ]);
  expect(onnodeclick.mock.calls[0][0]).toBe(nodes[1]);
});

test("a node's button says whether the node is selected, only where the application passes a selection", async () => {
  const props = { nodes, edges, label: "Anatomy", onnodeclick: () => {} };
  const { rerender } = render(GraphView, props);
  await openText(/^Graph as text/);
  const pressed = () =>
    nodes.map(({ label }) => ownButton(label)?.getAttribute("aria-pressed"));
  expect(pressed()).toEqual([null, null, null]);
  await rerender({ ...props, selected: ["a", "c"] });
  expect(pressed()).toEqual(["true", "false", "true"]);
  await rerender({ ...props, selected: [] });
  expect(pressed()).toEqual(["false", "false", "false"]);
});

// The words of its own for the button of a node's menu
const ACTIONS = {
  ...WORDS,
  actions: (label: string) => `What to do with ${label}`,
};

test("with onnodecontextmenu an entry has a button for the node's menu after its name, and each edge has none", async () => {
  const menu = { onnodecontextmenu: () => {} };
  const props = { nodes, edges, label: "Anatomy", messages: ACTIONS };
  const { rerender } = render(GraphView, {
    ...props,
    ...menu,
    onnodeclick: () => {},
  });
  await openText(/^Graph as text/);
  expect(outline()).toEqual([
    [
      "Heart",
      "Heart",
      "What to do with Heart",
      "to (is_a) Organ",
      "to (part_of) Chest",
    ],
    ["Organ", "Organ", "What to do with Organ", "from (is_a) Heart"],
    ["Chest", "Chest", "What to do with Chest", "from (part_of) Heart"],
  ]);
  for (const button of screen.getAllByRole("button", { name: /^What to do/ })) {
    expect(button.getAttribute("aria-haspopup")).toBe("menu");
    expect(button.className).toMatch(/^skg/);
  }
  // Where a click on the node means nothing, its name is plain text still
  await rerender({ ...props, ...menu, onnodeclick: undefined });
  expect(outline()[1]).toEqual([
    "Organ",
    "What to do with Organ",
    "from (is_a) Heart",
  ]);
  expect(entryOf("Organ")).toBeDefined();
});

test("without onnodecontextmenu no entry has a button for a menu, whatever else is listened to", async () => {
  const others = {
    onnodeclick: () => {},
    onedgecontextmenu: () => {},
    onbackgroundcontextmenu: () => {},
  };
  render(GraphView, { nodes, edges, label: "Anatomy", ...others });
  await openText(/^Graph as text/);
  expect(entries()).toHaveLength(3);
  expect(document.querySelector("[aria-haspopup]")).toBeNull();
});

test("the button for a node's menu hands over the application's own object and the place below itself, and is no click on the node", async () => {
  const onnodecontextmenu =
    vi.fn<(node: GraphNode, at: { x: number; y: number }) => void>();
  const onnodeclick = vi.fn();
  const menu = { onnodecontextmenu };
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    messages: ACTIONS,
    onnodeclick,
    ...menu,
  });
  await openText(/^Graph as text/);
  const button = screen.queryByRole("button", {
    name: "What to do with Organ",
  });
  expect(button).not.toBeNull();
  // jsdom lays nothing out
  const box = new DOMRect(100, 200, 40, 24);
  vi.spyOn(button!, "getBoundingClientRect").mockReturnValue(box);
  await fireEvent.click(button!);
  expect(onnodecontextmenu).toHaveBeenCalledTimes(1);
  const [node, { x, y }] = onnodecontextmenu.mock.calls[0];
  expect(node).toBe(nodes[1]);
  expect(x).toBeGreaterThanOrEqual(box.left);
  expect(x).toBeLessThanOrEqual(box.right);
  expect(y).toBeGreaterThanOrEqual(box.bottom);
  expect(y).toBeLessThanOrEqual(box.bottom + 8);
  expect(onnodeclick).not.toHaveBeenCalled();
});

test("the default name of the button for a node's menu names the node, also one without a label", async () => {
  const menu = { onnodecontextmenu: () => {} };
  render(GraphView, {
    nodes: [
      { id: "a", label: "Heart" },
      { id: "x0", label: " " },
    ],
    edges: [],
    label: "Anatomy",
    ...menu,
  });
  await openText(/^Graph as text/);
  const names = [...document.querySelectorAll("[aria-haspopup=menu]")].map(
    (button) => button.getAttribute("aria-label") ?? button.textContent,
  );
  expect(names).toEqual([
    expect.stringMatching(/\w.*Heart|Heart.*\w/),
    expect.stringMatching(/Node without a label|x0/),
  ]);
});

test.each([
  ["plain text", undefined, 0],
  ["a button", () => {}, 1],
])(
  "a node whose label is empty, blank or missing still has a name, in its entry as %s and in the links to it",
  async (_, onnodeclick, own) => {
    render(GraphView, {
      nodes: [
        { id: "x0", label: "" },
        { id: "x1", label: "  " },
        // As an application without types may pass it
        { id: "x2" } as GraphNode,
      ],
      edges: [
        { source: "x0", target: "x1", type: "is_a" },
        { source: "x1", target: "x2", type: "is_a" },
      ],
      label: "Anatomy",
      messages: WORDS,
      onnodeclick,
    });
    await openText(/^Graph as text/);
    // By messages.node, or by the id
    const name = (id: string) => `(Node without a label|${id})`;
    const is = (words: string) =>
      expect.stringMatching(new RegExp(`^${words}$`)) as string;
    const button = (id: string) => (own ? [is(name(id))] : []);
    expect(outline()).toEqual([
      [is(name("x0")), ...button("x0"), is(`to \\(is_a\\) ${name("x1")}`)],
      [
        is(name("x1")),
        ...button("x1"),
        is(`to \\(is_a\\) ${name("x2")}`),
        is(`from \\(is_a\\) ${name("x0")}`),
      ],
      [is(name("x2")), ...button("x2"), is(`from \\(is_a\\) ${name("x1")}`)],
    ]);
  },
);

test("there are default words for the edges that leave and those that arrive, also without a relation", () => {
  expect(DEFAULT_MESSAGES).toMatchObject({
    leaving: expect.any(Function) as unknown,
    arriving: expect.any(Function) as unknown,
  });
  const { leaving, arriving } = DEFAULT_MESSAGES;
  expect(leaving("part of")).toContain("part of");
  expect(arriving("part of")).toContain("part of");
  expect(arriving("part of")).not.toBe(leaving("part of"));
  for (const words of [leaving(undefined), arriving(undefined)]) {
    expect(words).toMatch(/\S/);
    expect(words).not.toMatch(/undefined/);
  }
  expect(arriving(undefined)).not.toBe(leaving(undefined));
});

test("the application words the summary of the text alternative", () => {
  const messages: Partial<GraphViewMessages> = {
    asText: (n, e) => `Als Text: ${n} Knoten, ${e} Kanten`,
  };
  render(GraphView, { nodes, edges, label: "Anatomie", messages });
  expect(screen.getByText("Als Text: 3 Knoten, 2 Kanten").tagName).toBe(
    "SUMMARY",
  );
});

// A node whose label is empty, so that the text needs every word: its name, the relations and the summary
function inWords(messages: Partial<GraphViewMessages>) {
  const graph = {
    nodes: [
      { id: "a", label: "Heart" },
      { id: "b", label: "", type: "organ" },
    ],
    edges: [{ source: "a", target: "b", type: "is_a" }],
    label: "Anatomy",
  };
  expect(() => render(GraphView, { ...graph, messages })).not.toThrow();
  return {
    notice: document.querySelector(".skg-notice")?.textContent,
    summary: document.querySelector("summary")?.textContent,
    outline: outline(),
  };
}

test.each(unusable(DEFAULT_MESSAGES))(
  "%s leave the view's own in the notice and the text",
  (_, messages) => {
    expect(inWords(messages)).toEqual({
      notice: expect.stringMatching(UNSUPPORTED) as string,
      summary: "Graph as text: 2 nodes, 1 edge",
      outline: [
        ["Heart", "is_a: Node without a label, organ"],
        ["Node without a label, organ", "is_a, from: Heart"],
      ],
    });
  },
);

test.each(unusable(DEFAULT_MESSAGES))(
  "%s leave the view's own for a graph without nodes",
  (_, messages) => {
    render(GraphView, { nodes: [], edges: [], label: "A", messages });
    expect(screen.getByRole("group").textContent.trim()).toBe(
      "No graph to show",
    );
  },
);

test("words that can be used are taken beside those that cannot, and a function's answers each on its own", () => {
  expect(
    inWords({
      unsupported: "",
      asText: (n, e) => `${n} Knoten, ${e} Kante`,
      node: (_, type) => (type === "organ" ? "Ein Organ" : ""),
      leaving: () => "",
      arriving: (relation) => (relation === "is_a" ? "umfasst" : ""),
    }),
  ).toEqual({
    notice: expect.stringMatching(UNSUPPORTED) as string,
    summary: "2 Knoten, 1 Kante",
    outline: [
      ["Heart", "is_a: Ein Organ"],
      ["Ein Organ", "umfasst Heart"],
    ],
  });
});

// As a translation may be: its texts read others of its own
class Translation {
  readonly unit = "Knoten";
  asText(nodes: number): string {
    return `${nodes} ${this.unit}`;
  }
}
test.each([
  [
    "an object",
    {
      unit: "Knoten",
      asText(nodes: number): string {
        return `${nodes} ${this.unit}`;
      },
    },
  ],
  ["a class", new Translation()],
])("words that are methods of %s find their own object", (_, messages) => {
  expect(inWords(messages).summary).toBe("2 Knoten");
});

test.each([
  ["the default", undefined, "No graph to show"],
  ["the application's", { empty: "Nothing found" }, "Nothing found"],
])(
  "a graph without nodes shows %s empty message and no text alternative",
  (_, messages, text) => {
    render(GraphView, { nodes: [], edges: [], label: "A", messages });
    expect(screen.getByRole("group").textContent.trim()).toBe(text);
    expect(document.querySelector("details, canvas")).toBeNull();
  },
);

test.each([
  ["the default", undefined, UNSUPPORTED],
  ["the application's", { unsupported: "No drawing here" }, "No drawing here"],
])(
  "without WebGL2, %s notice stands in place of the drawing, over the open text",
  async (_, messages, says) => {
    render(GraphView, { nodes, edges, label: "Anatomy", messages });
    expect(await screen.findByText(says)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(document.querySelector("canvas")).toBeNull();
    await waitFor(() => expect(text()?.open).toBe(true));
    expect(entries()).toHaveLength(3);
  },
);

test("without WebGL2 the default notice says in one sentence that the graph cannot be drawn and is shown as text", async () => {
  render(GraphView, { nodes, edges, label: "Anatomy" });
  const { textContent } = await screen.findByText(UNSUPPORTED);
  expect(textContent).toMatch(
    /^[^.]*cannot draw the graph[^.]*as text[^.]*\.$/,
  );
});

// With a drawing: site/browser/software.spec.ts
const useless = { getExtension: () => null };
test.each([
  ["WebGL2 is not given at all", nodes, null, UNSUPPORTED],
  [
    "the drawing cannot start",
    nodes,
    useless,
    /^The graph could not be drawn\.$/,
  ],
  ["there is no node", [], useless, /^No graph to show$/],
])(
  "where %s, that is the one notice, also when the browser refuses WebGL2 without a graphics card",
  async (_, given, context, says) => {
    vi.stubGlobal("WebGL2RenderingContext", class {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((
      _type: string,
      attributes?: WebGLContextAttributes,
    ) =>
      attributes?.failIfMajorPerformanceCaveat
        ? null
        : context) as unknown as HTMLCanvasElement["getContext"]);
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(GraphView, { nodes: given, edges: [], label: "Anatomy" });
    await screen.findByText(says);
    const notices = [...document.querySelectorAll(".skg-notice")];
    expect(notices.map(({ textContent }) => textContent)).toEqual([
      expect.stringMatching(says),
    ]);
  },
);

test.each([
  ["the default", undefined, "The graph could not be drawn."],
  ["the application's", { failed: "Try again later" }, "Try again later"],
])(
  "when the drawing cannot start, %s notice stands in its place, over the open text",
  async (_, messages, says) => {
    // A browser that says it has WebGL2, whose context then does nothing the drawing library needs
    vi.stubGlobal("WebGL2RenderingContext", class {});
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      getExtension: () => null,
    } as unknown as WebGL2RenderingContext);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    render(GraphView, { nodes, edges, label: "Anatomy", messages });
    expect(await screen.findByText(says)).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(logged).toHaveBeenCalledOnce();
    await waitFor(() => expect(text()?.open).toBe(true));
    expect(entries()).toHaveLength(3);
  },
);

// One of each issue: a second node with the id "a", an edge to a node that is not there, and a colour that cannot be
// read in the graph's style, which all three nodes use
function faulty() {
  const duplicate = { id: "a", label: "Second heart" };
  const dangling = { source: "a", target: "missing" };
  const graphStyle: GraphStyle = { node: { color: "var(--brand)" } };
  return {
    props: {
      nodes: [...nodes, duplicate],
      edges: [...edges, dangling],
      label: "Anatomy",
      graphStyle,
    },
    issues: [
      { kind: "duplicate-node", node: duplicate },
      { kind: "dangling-edge", edge: dangling },
      { kind: "unusable-style", field: "color", value: "var(--brand)" },
    ] satisfies DataIssue[],
  };
}

// The notice is there once the component has run its effects
const settled = () => screen.findByText(UNSUPPORTED);

const heard = (ondataissue: { mock: { calls: unknown[][] } }) =>
  ondataissue.mock.calls.map(([issue]) => issue as DataIssue);

test("the application hears of each duplicate node, dangling edge and unreadable colour once, and nothing is warned", async () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  const ondataissue = vi.fn();
  const { props, issues } = faulty();
  render(GraphView, { ...props, ondataissue });
  await settled();
  expect(heard(ondataissue)).toHaveLength(3);
  expect(heard(ondataissue)).toEqual(expect.arrayContaining(issues));
  expect(warned).not.toHaveBeenCalled();
});

test("a change of the data is heard anew; a change of anything else does not repeat what was heard", async () => {
  const ondataissue = vi.fn();
  const { props } = faulty();
  const { rerender } = render(GraphView, { ...props, ondataissue });
  await settled();
  await rerender({ label: "Renamed", messages: { empty: "Nothing" } });
  expect(screen.getByRole("group", { name: "Renamed" })).toBeTruthy();
  expect(heard(ondataissue)).toHaveLength(3);
  await rerender({ graphStyle: { node: { color: "var(--brand)", size: 9 } } });
  expect(heard(ondataissue)).toHaveLength(3);
  await rerender({ graphStyle: { node: { color: "#111111" } } });
  expect(heard(ondataissue)).toHaveLength(3);
  ondataissue.mockClear();
  await rerender({ nodes: [...props.nodes], edges: [...props.edges] });
  expect(heard(ondataissue).map((issue) => issue.kind)).toEqual(
    expect.arrayContaining(["duplicate-node", "dangling-edge"]),
  );
  expect(
    heard(ondataissue).filter((issue) => issue.kind !== "unusable-style"),
  ).toHaveLength(2);
});

test("the style callbacks are not called again when something else changes", async () => {
  const nodeStyle = vi.fn();
  const edgeStyle = vi.fn();
  const props = { nodes, edges, label: "Anatomy", nodeStyle, edgeStyle };
  const { rerender } = render(GraphView, props);
  await settled();
  expect([nodeStyle, edgeStyle].map((it) => it.mock.calls.length)).toEqual([
    3, 2,
  ]);
  await rerender({ label: "Renamed" });
  expect(screen.getByRole("group", { name: "Renamed" })).toBeTruthy();
  expect([nodeStyle, edgeStyle].map((it) => it.mock.calls.length)).toEqual([
    3, 2,
  ]);
});

test("every duplicate is heard, the first node of an id kept", async () => {
  const ondataissue = vi.fn();
  const second = { id: "a", label: "Second" };
  const third = { id: "a", label: "Third" };
  render(GraphView, {
    nodes: [nodes[0], second, third],
    edges: [],
    label: "Anatomy",
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toEqual([
    { kind: "duplicate-node", node: second },
    { kind: "duplicate-node", node: third },
  ]);
});

test("an unreadable colour of a callback or of the graph's style is heard with where it stands", async () => {
  const ondataissue = vi.fn();
  const graphStyle: GraphStyle = {
    edgeTypes: { part_of: { color: "black" } },
  };
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    graphStyle,
    nodeStyle: (node: GraphNode) =>
      node.id === "b" ? { borderColor: "#12" } : undefined,
    edgeStyle: (edge: GraphEdge) =>
      edge.type === "is_a" ? { color: "red" } : undefined,
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toHaveLength(3);
  expect(heard(ondataissue)).toEqual(
    expect.arrayContaining([
      {
        kind: "unusable-style",
        field: "edgeTypes.part_of.color",
        value: "black",
      },
      {
        kind: "unusable-style",
        field: "borderColor",
        value: "#12",
        of: nodes[1],
      },
      { kind: "unusable-style", field: "color", value: "red", of: edges[0] },
    ]),
  );
});

test("without a handler each issue is a warning in development", async () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(GraphView, faulty().props);
  await settled();
  expect(warned).toHaveBeenCalledTimes(3);
});

test.each([
  ["with a handler", vi.fn()],
  ["without a handler", undefined],
])(
  "clean data and readable colours raise no issue and no warning, %s",
  async (_, ondataissue) => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const graphStyle: GraphStyle = {
      node: { color: "#123456" },
      edge: { color: "rgb(1, 2, 3)" },
    };
    render(GraphView, {
      nodes,
      edges,
      label: "Anatomy",
      graphStyle,
      ondataissue,
    });
    await settled();
    expect(warned).not.toHaveBeenCalled();
    if (ondataissue) expect(ondataissue).not.toHaveBeenCalled();
  },
);

test("relayout() and fit() do nothing while there is no drawing", () => {
  const { component } = render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(screen.getByText(UNSUPPORTED)).toBeTruthy();
  const graph = component as { relayout(): void; fit(): void };
  expect(() => {
    graph.relayout();
    graph.fit();
  }).not.toThrow();
});

test("an application's effect that calls the view's methods runs once", async () => {
  const { rerender } = render(EffectHost, { nodes: nodes.slice(0, 1) });
  await settled();
  expect(document.title).toBe("effect ran 1");
  // Nor again when the data change, by which flyTo() finds the entry
  await waitFor(() => expect(document.activeElement?.tagName).toBe("LI"));
  (document.activeElement as HTMLElement).blur();
  await rerender({ nodes });
  await settled();
  expect(document.title).toBe("effect ran 1");
  expect(document.activeElement).toBe(document.body);
});

test.each([
  [
    "showNode leaves out a node and its edges",
    { showNode: (node: GraphNode) => node.id !== "b" },
    "Graph as text: 2 nodes, 1 edge",
    [
      ["Heart", "to (part_of) Chest"],
      ["Chest", "from (part_of) Heart"],
    ],
  ],
  [
    "showEdge leaves out an edge and no node",
    { showEdge: (edge: GraphEdge) => edge.type !== "is_a" },
    "Graph as text: 3 nodes, 1 edge",
    [
      ["Heart", "to (part_of) Chest"],
      ["Organ"],
      ["Chest", "from (part_of) Heart"],
    ],
  ],
])("%s, in the text and the counts", async (_, shows, summary, list) => {
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    messages: WORDS,
    ...shows,
  });
  await openText(summary);
  expect(outline()).toEqual(list);
});

test("the text follows the state a predicate reads", async () => {
  render(HidingHost, { messages: WORDS });
  await openText("Graph as text: 3 nodes, 2 edges");
  await fireEvent.click(screen.getByText("Hide the organ"));
  await waitFor(() =>
    expect(outline()).toEqual([
      ["Heart", "to (part_of) Chest"],
      ["Chest", "from (part_of) Heart"],
    ]),
  );
  expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
  await fireEvent.click(screen.getByText("Show all"));
  await waitFor(() => expect(entries()).toHaveLength(3));
  expect(screen.getByText("Graph as text: 3 nodes, 2 edges")).toBeTruthy();
});

test("an unreadable colour of a state is heard once, as one of the graph's style", async () => {
  const ondataissue = vi.fn();
  const graphStyle = {
    states: {
      node: { muted: { color: "red" } },
      edge: { hovered: { color: "var(--hover)" } },
    },
  };
  render(GraphView, {
    nodes,
    edges,
    label: "Anatomy",
    graphStyle,
    ondataissue,
  });
  await settled();
  expect(heard(ondataissue)).toHaveLength(2);
  expect(heard(ondataissue)).toEqual(
    expect.arrayContaining([
      { kind: "unusable-style", field: "color", value: "red" },
      { kind: "unusable-style", field: "color", value: "var(--hover)" },
    ]),
  );
});

interface Flying {
  readonly flyTo: (id: string) => void;
}

test.each([
  ["the entry itself", undefined, "LI"],
  ["the entry's button", () => {}, "BUTTON"],
])(
  "without a drawing flyTo() moves the focus to %s, opening the text if it is closed, as often as it is called",
  async (_, onnodeclick, element) => {
    const { component } = render(GraphView, {
      nodes,
      edges,
      label: "Anatomy",
      onnodeclick,
    });
    const { flyTo } = component as unknown as Flying;
    const arrived = () =>
      waitFor(() => {
        const { activeElement } = document;
        expect(activeElement?.tagName).toBe(element);
        expect(nameOf(activeElement!)).toBe("Chest");
      });
    await closeText();
    flyTo("c");
    await arrived();
    expect(text()?.open).toBe(true);
    (document.activeElement as HTMLElement).blur();
    flyTo("c");
    await arrived();
  },
);

test.each([
  ["unknown", "nobody"],
  ["hidden", "b"],
])(
  "without a drawing flyTo() with an id that is %s neither opens the text nor moves the focus",
  async (_, id) => {
    const { component } = render(GraphView, {
      nodes,
      edges,
      label: "Anatomy",
      showNode: (node: GraphNode) => node.id !== "b",
    });
    const { flyTo } = component as unknown as Flying;
    await closeText();
    const summary = screen.getByText(/^Graph as text/);
    summary.tabIndex = 0;
    summary.focus();
    flyTo(id);
    // What it may have queued has run
    await new Promise((done) => setTimeout(done));
    expect(textList()).toBeNull();
    expect(document.activeElement).toBe(summary);
    flyTo("a");
    await waitFor(() => expect(nameOf(document.activeElement!)).toBe("Heart"));
    flyTo(id);
    await new Promise((done) => setTimeout(done));
    expect(nameOf(document.activeElement!)).toBe("Heart");
  },
);

test.each([
  ["whose place in the list changes", ["b", "c"], "Chest"],
  ["that goes", ["a", "b"], undefined],
])(
  "without a drawing flyTo() to a node %s with the same update goes to that node or to none",
  async (_, stay, arrived) => {
    const { component, rerender } = render(GraphView, {
      nodes,
      edges: [],
      label: "Anatomy",
    });
    await openText(/^Graph as text/);
    (component as unknown as Flying).flyTo("c");
    await rerender({ nodes: nodes.filter(({ id }) => stay.includes(id)) });
    await new Promise((done) => setTimeout(done));
    const { activeElement } = document;
    expect(
      activeElement === document.body ? undefined : nameOf(activeElement!),
    ).toBe(arrived);
  },
);

test("without a drawing fitNodes() neither opens the text nor moves the focus", async () => {
  const { component } = render(GraphView, { nodes, edges, label: "Anatomy" });
  await waitFor(() => expect(text()?.open).toBe(true));
  await closeText();
  const { activeElement } = document;
  const { fitNodes } = component as unknown as {
    readonly fitNodes: (ids: readonly string[]) => void;
  };
  fitNodes(["a", "b"]);
  await new Promise((done) => setTimeout(done));
  expect(text()?.open).toBe(false);
  expect(document.activeElement).toBe(activeElement);
});

test("flyTo() called before it is known that there is no drawing goes to the entry then", async () => {
  // Without data nothing has been tried yet
  const { component, rerender } = render(GraphView, {
    nodes: [],
    edges: [],
    label: "Anatomy",
  });
  (component as unknown as Flying).flyTo("c");
  await rerender({ nodes });
  await waitFor(() => expect(nameOf(document.activeElement!)).toBe("Chest"));
});

test("without a drawing the text of a very large graph opens only when it is asked for", async () => {
  const many = Array.from({ length: 10_001 }, (_, i) => ({
    id: `n${i}`,
    label: `n${i}`,
  }));
  const { rerender } = render(GraphView, { nodes, edges, label: "Anatomy" });
  await waitFor(() => expect(text()?.open).toBe(true));
  await rerender({ nodes: many, edges: [] });
  expect(text()?.open).toBe(false);
  expect(textList()).toBeNull();
  await rerender({ nodes, edges });
  expect(text()?.open).toBe(true);
  await closeText();
  await rerender({ nodes: many.slice(0, 5), edges: [] });
  expect(text()?.open).toBe(false);
});

// Shown only over a drawing, which jsdom has not: site/browser/settle.spec.ts
test("there is a default text for the notice that the graph is being arranged", () => {
  expect(DEFAULT_MESSAGES.arranging).toMatch(/arrang/i);
});

interface Zoomed {
  zoomIn(): void;
  zoomOut(): void;
}

test.each([
  ["without WebGL2", { nodes, edges }, UNSUPPORTED],
  ["without data", { nodes: [], edges: [] }, "No graph to show"],
])(
  "%s there are no controls of a drawing, and zoomIn() and zoomOut() do nothing",
  async (_, graphData, shows) => {
    const { component } = render(GraphView, { ...graphData, label: "Anatomy" });
    expect(await screen.findByText(shows)).toBeTruthy();
    expect(screen.queryByRole("group", { name: "View" })).toBeNull();
    expect(screen.queryByRole("application")).toBeNull();
    const graph = component as unknown as Zoomed;
    expect(() => {
      graph.zoomIn();
      graph.zoomOut();
    }).not.toThrow();
  },
);

test("when the drawing cannot start there are no controls of it", async () => {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    getExtension: () => null,
  } as unknown as WebGL2RenderingContext);
  vi.spyOn(console, "error").mockImplementation(() => {});
  render(GraphView, { nodes, edges, label: "Anatomy" });
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  expect(screen.queryByRole("group", { name: "View" })).toBeNull();
  expect(screen.queryByRole("application")).toBeNull();
});

// Shown only over a drawing, which jsdom has not: site/browser/keyboard.spec.ts
test("there are default words for the node button's name and the description of the keys", () => {
  const { keys, node } = DEFAULT_MESSAGES;
  expect(node("Heart", "organ")).toMatch(/Heart.*organ|organ.*Heart/);
  expect(node("Heart", undefined)).toContain("Heart");
  expect(node("Heart", undefined)).not.toMatch(/undefined/);
  // A label may be empty, and a button must still have a name
  expect(node("", undefined)).toMatch(/\S/);
  expect(keys).toMatch(/arrow/i);
});

// Shown only over a drawing, which jsdom has not: site/browser/controls.spec.ts
test("there are default names for the buttons and their group", () => {
  const { controls, zoomIn, zoomOut, fit } = DEFAULT_MESSAGES;
  expect([controls, zoomIn, zoomOut, fit]).toEqual([
    expect.stringMatching(/\S/),
    expect.stringMatching(/in/i),
    expect.stringMatching(/out/i),
    expect.stringMatching(/whole/i),
  ]);
});

test("where nothing is drawn, no layout is reported", async () => {
  const onlayout = vi.fn();
  render(GraphView, { nodes, edges, label: "Anatomy", onlayout });
  await screen.findByText(UNSUPPORTED);
  expect(onlayout).not.toHaveBeenCalled();
});

test.each([
  ["open", true],
  ["closed by the user", false],
])(
  "a graph as text that is %s is so again after the data have changed or were gone for a moment",
  async (_, open) => {
    const props = { nodes, edges, label: "Anatomy" };
    const { rerender } = render(GraphView, props);
    await (open ? openText(/^Graph as text/) : closeText());
    await rerender({ ...props, nodes: nodes.slice(0, 2) });
    expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
    expect(text()?.open).toBe(open);
    await rerender({ ...props, nodes: [], edges: [] });
    expect(text()).toBeNull();
    await rerender(props);
    await waitFor(() => expect(text()?.open).toBe(open));
    expect(entries()).toHaveLength(open ? 3 : 0);
  },
);

// With a drawing: site/browser/png.spec.ts
test.each([
  ["without WebGL2", { nodes, edges }, /WebGL ?2/],
  ["of no nodes", { nodes: [], edges: [] }, /empty|no node|no graph|nothing/i],
])(
  "a picture of a graph %s is refused with an Error that says why",
  async (_, data, why) => {
    const { component } = render(GraphView, { ...data, label: "Anatomy" });
    const { toPng } = component as { toPng?: () => Promise<Blob> };
    const answer = await toPng?.().catch((error: unknown) => error);
    expect(answer).toBeInstanceOf(Error);
    expect((answer as Error).message).toMatch(why);
  },
);

test("a graph that is gone before it has begun refuses its pictures", async () => {
  const target = document.body.appendChild(document.createElement("div"));
  const props = { nodes, edges, label: "Anatomy" };
  const graph = mount(GraphView, { target, props }) as {
    toPng: () => Promise<Blob>;
  };
  const early = graph.toPng();
  void unmount(graph);
  await expect(early).rejects.toThrow(/no longer/);
  await expect(graph.toPng()).rejects.toThrow(/no longer/);
});
