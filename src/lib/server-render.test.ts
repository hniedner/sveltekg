// @vitest-environment node
// Plain Node, as a server render runs: no DOM and no WebGL.
import { render } from "svelte/server";
import { expect, test, vi } from "vitest";
import MapHost from "../../test/MapHost.svelte";
import { unusable } from "../../test/unusable-words.ts";
import type { GraphViewProps } from "./index.ts";
import { DEFAULT_MESSAGES } from "./messages.ts";

test("importing the package does not touch the drawing library", async () => {
  // Importing sigma here throws "WebGL2RenderingContext is not defined"
  await expect(import("./index.ts")).resolves.toHaveProperty("GraphView");
});

test("a server render names the group and draws nothing", async () => {
  const { GraphView } = await import("./index.ts");
  const { body } = render(GraphView, {
    props: {
      nodes: [{ id: "a", label: "Heart" }],
      edges: [],
      label: "Anatomy",
    },
  });
  expect(body).toContain('role="group"');
  expect(body).toContain('aria-label="Anatomy"');
  expect(body).not.toContain("<canvas");
  // The server cannot know whether the browser has WebGL2, nor whether only in software
  expect(body).not.toContain("skg-notice");
});

// Comments of Svelte's own and opening tags may stand between the status and its words
test("a server render has the status in which the view says of itself, empty or with its words", async () => {
  const { GraphView } = await import("./index.ts");
  const body = (nodes: { id: string; label: string }[]) =>
    render(GraphView, { props: { nodes, edges: [], label: "Anatomy" } }).body;
  expect(body([{ id: "a", label: "Heart" }])).toMatch(
    /role="status"[^>]*>(?:<!--[^>]*-->|\s)*<\/div>/,
  );
  expect(body([])).toMatch(
    /role="status"[^>]*>(?:<!--[^>]*-->|<[a-z][^>]*>|\s)*No graph to show/,
  );
});

const ANATOMY = {
  nodes: [
    { id: "a", label: "Heart", type: "organ" },
    { id: "b", label: "Chest & back", type: "region" },
    { id: "c", label: "Lung", type: "organ" },
  ],
  edges: [
    { source: "a", target: "b", type: "part_of" },
    { source: "c", target: "b", type: "part_of" },
    { source: "a", target: "c" },
  ],
  label: "Anatomy",
};
const markupOf = async (props: Partial<GraphViewProps> = {}) => {
  const { GraphView } = await import("./index.ts");
  return render(GraphView, { props: { ...ANATOMY, ...props } }).body;
};
// Comments of Svelte's own, and elements that only keep names apart: what is beside them reads on
const WITHIN = ["!--", "bdi>", "/bdi>"];
// What is there to read, element by element
const read = (markup: string) =>
  markup
    .split("<")
    .reduce<string[]>((texts, part) => {
      const text = part.slice(part.indexOf(">") + 1);
      const isWithin = WITHIN.some((start) => part.startsWith(start));
      return isWithin
        ? [...texts.slice(0, -1), `${texts.at(-1) ?? ""}${text}`]
        : [...texts, text];
    }, [])
    .map((text) => text.trim())
    .filter(Boolean);

test("a server's page has the whole graph as text, each node with its type and its edges, in a part that is closed", async () => {
  const markup = await markupOf({
    typeLabels: { edge: { part_of: "part of" } },
  });
  expect(read(markup)).toEqual([
    "Graph as text: 3 nodes, 3 edges",
    "Heart, organ",
    "part of: Chest &amp; back",
    "to: Lung",
    "Chest &amp; back, region",
    "part of, from: Heart; Lung",
    "Lung, organ",
    "part of: Chest &amp; back",
    "from: Heart",
  ]);
  expect(markup).toMatch(/<details[^>]*>/);
  expect(markup).not.toMatch(/<details[^>]*\sopen/);
});

test("in a server's page the entry of a node without edges has no list, which would be read as an empty one", async () => {
  const lists = async (props: Partial<GraphViewProps>) =>
    (await markupOf(props)).match(/<ul/g);
  expect(await lists({ edges: [] })).toHaveLength(1);
  expect(await lists({ edges: ANATOMY.edges.slice(0, 1) })).toHaveLength(3);
});

test("a server's page says which nodes are selected", async () => {
  const markup = await markupOf({ selected: ["c"] });
  expect(read(markup)).toContain("Lung, organ, selected");
});

test("in a server's page a name that turns the direction of reading keeps that to itself", async () => {
  const turned = "Eve\u202Eab\u202C";
  const markup = await markupOf({
    nodes: [{ id: "a", label: turned }, ...ANATOMY.nodes.slice(1)],
    edges: ANATOMY.edges.slice(0, 1).map((edge) => ({ ...edge, type: turned })),
  });
  // Its own entry, the relation at both ends, and its name at the other end
  expect(markup.match(/<bdi>[^<]*\u202E[^<]*<\/bdi>/g)).toHaveLength(4);
  expect(markup.replace(/<bdi>[^<]*<\/bdi>/g, "")).not.toContain("\u202E");
});

test("a server's page offers nothing that works only with the script, and says that the drawing is yet to come", async () => {
  const markup = await markupOf({
    onnodeclick: () => {},
    onnodecontextmenu: () => {},
  });
  expect(markup).not.toMatch(/<button|role="application"/);
  expect(markup).toMatch(/role="img"[^>]* aria-busy="true"/);
});

test("a server's page has the text of a graph with 2,000 nodes and 3,000 edges, and of a larger one only how large it is", async () => {
  const large = (nodeCount: number) => ({
    nodes: Array.from({ length: nodeCount }, (_, i) => ({
      id: `${i}`,
      label: `Node ${i}`,
    })),
    edges: Array.from({ length: 3_000 }, (_, i) => ({
      source: `${i % nodeCount}`,
      target: "0",
    })),
  });
  const words = read(await markupOf(large(2_000)));
  expect(words).toContain("Node 1999");
  expect(words.length).toBeGreaterThan(4_000);
  expect(read(await markupOf(large(2_001)))).toEqual([
    "Graph as text: 2001 nodes, 3000 edges",
  ]);
});

test("nothing of a hidden node or edge is in a server's page, whatever else points at it", async () => {
  const secret = { id: "secret-id", label: "Secret name", type: "secret-type" };
  const markup = await markupOf({
    nodes: [...ANATOMY.nodes, secret],
    edges: [
      ...ANATOMY.edges,
      { source: "a", target: "secret-id", label: "Secret way" },
      { source: "a", target: "c", label: "Secret bond" },
    ],
    showNode: ({ id }) => id !== "secret-id",
    showEdge: ({ label }) => label !== "Secret bond",
    selected: ["secret-id"],
    spotlight: "secret-id",
    pointedNode: "secret-id",
    typeLabels: { node: { "secret-type": "Secret sort" } },
    onnodeclick: () => undefined,
  });
  expect(markup).toContain("3 nodes, 3 edges");
  expect(markup).not.toMatch(/secret/i);
});

// Two nodes, or one among many, with a long name that each edge would have written once more
test.each([
  ["between two nodes", 2, 4_000],
  ["at one node", 2_000, 2_000],
])(
  "very long names with many edges %s do not make a very large page of a server",
  async (_, nodeCount, edgeCount) => {
    const name = "Lymph node ".repeat(1_000);
    const nodes = Array.from({ length: nodeCount }, (_, i) => ({
      id: `${i}`,
      label: i === 0 || nodeCount === 2 ? name : `Node ${i}`,
    }));
    const edges = Array.from({ length: edgeCount }, (_, i) => ({
      source: `${1 + (i % (nodeCount - 1))}`,
      target: "0",
    }));
    const markup = await markupOf({ nodes, edges });
    expect(markup.length).toBeLessThan(1_500_000);
  },
);

// A node that is told by its type alone is named by the words for that
test("the words for a node are asked for a few times, however many edges it has, and with no more of a long type than is read", async () => {
  const node = vi.fn(DEFAULT_MESSAGES.node);
  const nodes = [
    { id: "a", label: "", type: "x".repeat(16_383) },
    { id: "b", label: "Heart" },
  ];
  const edges = Array.from({ length: 4_000 }, () => ({
    source: "b",
    target: "a",
  }));
  const markup = await markupOf({ nodes, edges, messages: { node } });
  expect(node.mock.calls.length).toBeLessThan(20);
  expect(markup.length).toBeLessThan(1_500_000);
});

test("of relations and types no more stands in a server's page than of names, however long they are", async () => {
  const relations = async (letters: number) =>
    read(
      await markupOf({
        edges: [{ source: "a", target: "b", label: "&".repeat(letters) }],
      }),
    ).length;
  expect(await relations(100)).toBeGreaterThan(1);
  expect(await relations(16_383)).toBe(await relations(100));
  const typed = { nodes: [{ id: "a", label: "", type: "x".repeat(16_383) }] };
  expect((await markupOf({ ...typed, edges: [] })).length).toBeLessThan(5_000);
});

test.each(unusable(DEFAULT_MESSAGES))(
  "%s leave the drawing and the text their own names",
  async (_, messages) => {
    const { GraphView } = await import("./index.ts");
    const props = {
      nodes: [{ id: "a", label: "Heart" }],
      edges: [],
      label: "Anatomy",
    };
    const markup = (more: object) =>
      render(GraphView, { props: { ...props, ...more } }).body;
    const own = markup({});
    expect(own).toContain('aria-label="Anatomy: 1 node, 0 edges"');
    expect(own).toContain("Graph as text: 1 node, 0 edges");
    expect(() => markup({ messages })).not.toThrow();
    expect(markup({ messages })).toBe(own);
  },
);

test("a server render of the chooser has its label, its names and the current layout", async () => {
  const { GraphLayoutChooser } = await import("./index.ts");
  const { body } = render(GraphLayoutChooser, {
    props: {
      layouts: ["auto", "grid"],
      layout: "grid",
      resolved: "grid",
      onchoose: () => {},
    },
  });
  // Svelte's own comments, which hold no letters, may stand before a text
  expect(body).toMatch(/<label[^>]*>[^a-zA-Z]*Layout/);
  expect(body).toContain("Automatic");
  expect(body).toMatch(/<option[^>]* selected[^>]*>[^a-zA-Z]*Grid/);
  expect(body.match(/<option[^>]* selected/g)).toHaveLength(1);
});

test("a server render of the chooser without a layout has none of its layouts chosen", async () => {
  const { GraphLayoutChooser } = await import("./index.ts");
  const { body } = render(GraphLayoutChooser, {
    props: {
      layouts: ["auto", "grid"],
      layout: undefined,
      onchoose: () => {},
    },
  });
  const chosen = body.match(/<option[^>]* selected[^>]*>[^<]*/g);
  expect(chosen).toHaveLength(1);
  expect(chosen![0]).not.toMatch(/Automatic|Grid/);
});

test("a server render of the legend has its names, entries and samples, and no style attribute", async () => {
  const { GraphLegend } = await import("./index.ts");
  const { body } = render(GraphLegend, {
    props: {
      graphStyle: {
        nodeTypes: { organ: { shape: "square", color: "#d00000" } },
        edgeTypes: { is_a: { width: 4 } },
      },
      typeLabels: { node: { organ: "Organ" }, edge: { is_a: "is a" } },
      hidden: { edge: ["is_a"] },
      ontoggle: () => {},
    },
  });
  for (const text of ["Legend", "Nodes", "Edges", "Organ", "is a"])
    expect(body).toContain(text);
  expect(body.match(/<svg/g)).toHaveLength(2);
  expect(body).not.toMatch(/\sstyle=/);
});

test("a server render of the search has its label and a closed combobox, and no style attribute", async () => {
  const { GraphSearch } = await import("./index.ts");
  const { body } = render(GraphSearch, {
    props: { nodes: [{ id: "a", label: "Heart" }], onchoose: () => {} },
  });
  expect(body).toContain("Find a node");
  expect(body).toMatch(/<input[^>]* role="combobox"/);
  expect(body).toContain('aria-expanded="false"');
  expect(body).not.toContain("Heart");
  expect(body).not.toMatch(/\sstyle=/);
});

test("a server render of the menu has nothing of it while it is closed, and no style attribute when it is open", async () => {
  const { GraphMenu } = await import("./index.ts");
  const rendered = (at?: { x: number; y: number }) =>
    render(GraphMenu, {
      props: {
        at,
        items: [{ label: "Expand", onselect: () => {} }],
        label: "Heart",
        onclose: () => {},
      },
    }).body;
  expect(rendered()).not.toContain("Expand");
  expect(rendered({ x: 1, y: 2 })).not.toMatch(/\sstyle=/);
});

test("a server render of a graph with an overview map has what else lies over the drawing, but no map, and no style attribute", async () => {
  await expect(import("./index.ts")).resolves.toHaveProperty("GraphMinimap");
  const { body } = render(MapHost, {
    props: { nodes: [{ id: "a", label: "Heart" }] },
  });
  expect(body).toContain("Words of its own");
  expect(body).not.toContain("Overview of the graph");
  expect(body).not.toContain("skg-minimap");
  expect(body).not.toMatch(/\sstyle=/);
});

test("a filter that fails costs a server the graph and not the page, and nothing of the data is in it", async () => {
  const count = (() => 3) as unknown as () => boolean;
  const markup = await markupOf({ showNode: count });
  expect(read(markup)).toEqual(["This graph cannot be shown."]);
  expect(markup).not.toMatch(/Heart|Lung|organ/);
});

test("a server's page reads each box with its note, also one with a very long name", async () => {
  const markup = await markupOf({
    nodes: [
      { id: "a", label: "Heart", type: "organ", data: { code: 5650 } },
      { id: "b", label: "x".repeat(16_384), type: "organ" },
    ],
    edges: [],
    graphStyle: { nodeTypes: { organ: { box: { noteBy: "code" } } } },
  });
  expect(read(markup)).toContain("Heart, 5650");
  expect(markup).not.toContain("<canvas");
});
