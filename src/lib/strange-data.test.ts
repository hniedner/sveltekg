// What strangers' data and a database's own values can be, where the types of the package say otherwise.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { usableData } from "./data.ts";
import { findNodes } from "./find.ts";
import { graphAsText } from "./text.ts";
import {
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type GraphEdge,
  type GraphNode,
} from "./index.ts";
import { toGraph } from "./graph.ts";
import { written } from "./label-text.ts";
import { Positions } from "./layout/positions.ts";
import { resolveStyles } from "./style.ts";
import { listKeys, textOfType } from "./type-labels.ts";

const TEXTLESS = JSON.parse('{"toString":1,"valueOf":1}') as string;
const textsOf = (selector: string) =>
  [...document.querySelectorAll(selector)].map(({ textContent }) =>
    textContent.replace(/\s+/g, " ").trim(),
  );

test.each<[string, unknown[]]>([
  ["a number and a text", [1, "1"]],
  ["none and its name", [undefined, "undefined"]],
  ["null and its name", [null, "null"]],
  ["a list and its text", [["a"], "a"]],
  ["two objects", [{}, {}]],
  ["the same twice, and one named like its key", ["a", "a", "1 a", "0 a"]],
])("a legend with types that read alike, %s, has them all", (_, types) => {
  render(GraphLegend, { nodeTypes: types as string[] });
  expect(screen.getAllByRole("listitem")).toHaveLength(types.length);
});

test("what is a number and the same as a text keep their keys when the other comes before", () => {
  const keysOf = listKeys();
  const [only] = keysOf(["1"]);
  expect(keysOf([1 as never, "1"])[1]).toBe(only);
  expect(keysOf(["1", 1 as never])[0]).toBe(only);
});

test("a colour as long as a text is none, and is not read through", () => {
  const long = `rgb(${" ".repeat(1_000_000)}0,0,0)`;
  const { issues } = resolveStyles(
    { nodes: [{ id: "a", label: "A" }], edges: [] },
    { nodeStyle: () => ({ color: long }) },
  );
  expect(issues.map(({ kind }) => kind)).toEqual(["unusable-style"]);
});

test("a type of which no text can be made has no entry in a legend", () => {
  render(GraphLegend, { nodeTypes: [TEXTLESS, "organ"] });
  expect(textsOf("li")).toEqual(["organ"]);
});

test("words for a type of which no text can be made leave the type its own", () => {
  expect(textOfType({ t: TEXTLESS }, "t")).toBe("t");
  render(GraphView, {
    nodes: [
      { id: "a", label: "Heart", type: "t" },
      { id: "b", label: "Aorta" },
    ],
    edges: [{ source: "a", target: "b", type: "t" }],
    label: "Anatomy",
    typeLabels: { node: { t: TEXTLESS }, edge: { t: TEXTLESS } },
  });
  expect(screen.getByText(/^Graph as text: 2 nodes/)).toBeTruthy();
});

test("a word for a type is written by its first 200 letters", () => {
  expect(textOfType({ t: "x".repeat(200) }, "t")).toHaveLength(200);
  expect(textOfType({ t: "x".repeat(100_000) }, "t")).toHaveLength(200);
  expect(textOfType({ t: 7 as never }, "t")).toBe("7");
  expect(textOfType({ t: ["x"] as never }, "t")).toBe("t");
});

test.each<[string, unknown]>([
  ["a list", ["a"]],
  ["an object", {}],
  ["true", true],
  // As some databases' drivers give; an edge between two of them left the drawing empty
  ["a BigInt", 5n],
])("a node whose id is %s is left out and told", (_, id) => {
  const odd = { id, label: "Valve" } as unknown as GraphNode;
  const good = { id: "a", label: "Heart" };
  const edge = { source: id, target: id } as unknown as GraphEdge;
  const { nodes, edges, issues } = usableData([odd, good], [edge]);
  expect([nodes, edges]).toEqual([[good], []]);
  expect(issues.map(({ kind }) => kind)).toContain("unusable-node");
});

const CYCLE: { self?: unknown } = {};
CYCLE.self = CYCLE;
// A layout and the drawing tell edges apart by them
test.each([5n, 0n, [5n], { low: 5n }, CYCLE, 7, true])(
  "edges whose label and type are %o are drawn",
  (odd) => {
    const nodes = ["a", "b", "c"].map((id) => ({ id, label: id }));
    const ends = [
      ["a", "b"],
      ["b", "c"],
    ];
    const given = ends.map(([source, target]) => ({
      ...{ source, target, label: odd, type: odd },
    })) as unknown as GraphEdge[];
    const data = usableData(nodes, given);
    expect(data.edges).toHaveLength(2);
    for (const layout of ["hierarchy", "radial", "force"] as const) {
      const positions = new Positions(() => undefined);
      const { positions: places } = positions.update(data, layout, {});
      const drawn = toGraph(data, resolveStyles(data, {}), places);
      expect(drawn.size).toBe(2);
      positions.update({ nodes, edges: [...data.edges] }, layout, {});
    }
  },
);

test.each([[[["a"]]], [["a"], "b"], Symbol("a")])(
  "a label that is %o is told, and its record left out",
  (label) => {
    const node = { id: "a", label } as unknown as GraphNode;
    expect(usableData([node], []).nodes).toEqual([]);
    const ends = { source: "b", target: "b", label } as unknown as GraphEdge;
    const graph = usableData([{ id: "b", label: ["Heart"] } as never], [ends]);
    expect([graph.nodes.length, graph.edges.length]).toEqual([1, 0]);
  },
);

test("the search finds of two nodes with one id the one that is drawn", () => {
  const nodes = [
    { id: "admin", label: "Site administrator" },
    { id: "admin", label: "Help desk" },
  ];
  expect(findNodes(nodes, "help").total).toBe(0);
  expect(findNodes(nodes, "admin").matches).toEqual([nodes[0]]);
});

test.each([
  ["how a letter with an accent is made up", "Jos\u00e9", "Jose\u0301"],
  ["what blanks stand between their words", "Jos Lima", "Jos \t\n Lima"],
])(
  "names that differ only in %s have their ids in the search",
  async (_, one, other) => {
    render(GraphSearch, {
      nodes: [
        { id: "x1", label: one },
        { id: "x2", label: other },
      ],
      onchoose: () => undefined,
    });
    await fireEvent.input(screen.getByRole("combobox"), {
      target: { value: "jos" },
    });
    expect(textsOf("[role=option] small")).toEqual(["(x1)", "(x2)"]);
  },
);

test("a name after very many characters that are not seen is read where it is cut", () => {
  expect(written(`${"\u200B ".repeat(300)}Mallory`)).toBe("Mallory");
  expect(written(`\u200B${"x".repeat(300)}`)).toBe(`${"x".repeat(199)}…`);
  // What is seen is no longer than a label may be
  expect(written(`\u200B${"x".repeat(200)}`)).toBe("x".repeat(200));
});

test("a label that is cut keeps the blanks between its words", () => {
  expect(written("Left lung ".repeat(30))).toMatch(/^Left lung Left lung /);
});

test("an edge whose label shows nothing is named by its type in the text", () => {
  const nodes = ["a", "b"].map((id) => ({ id, label: id }));
  const edge = { source: "a", target: "b", label: "\u200B", type: "part_of" };
  const [{ leaving }] = graphAsText({ nodes, edges: [edge] });
  expect(leaving.map(({ relation }) => relation)).toEqual(["part_of"]);
});

test("a letter goes to an item of a menu whose label is a number", async () => {
  render(GraphMenu, {
    at: { x: 0, y: 0 },
    items: ["One", 7 as never].map((label) => ({
      label,
      onselect: () => undefined,
    })),
    label: "Node",
    onclose: () => undefined,
  });
  await fireEvent.keyDown(screen.getByRole("menu"), { key: "7" });
  expect(document.activeElement?.textContent.trim()).toBe("7");
});

test("accents in any number and order do not hold up the search", async () => {
  const label = `a${"\u0301\u0323".repeat(499)}`;
  render(GraphSearch, {
    nodes: Array.from({ length: 50 }, (_, i) => ({ id: `${i}`, label })),
    onchoose: () => undefined,
    limit: 50,
  });
  const from = performance.now();
  await fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "a" },
  });
  expect(textsOf("[role=option] small")).toHaveLength(50);
  expect(performance.now() - from).toBeLessThan(1_000);
});

test("where there is no drawing flyTo goes to the entry of a node whose id is a number", async () => {
  const { component } = render(GraphView, {
    nodes: [1, 2].map((id) => ({ id, label: `Node ${id}` })) as never,
    edges: [],
    label: "Anatomy",
  });
  await screen.findByText(/^Graph as text/);
  (component as unknown as { flyTo(id: unknown): void }).flyTo(2);
  await vi.waitFor(() =>
    expect(document.activeElement?.textContent.trim()).toBe("Node 2"),
  );
});

test("an edge whose label is empty is not the one that has none, and both are called by their type", () => {
  const nodes = ["a", "b"].map((id) => ({ id, label: id }));
  const edge = { source: "a", target: "b", type: "part_of" };
  const data = { nodes, edges: [edge, { ...edge, label: "" }, { ...edge }] };
  const places = new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
  const drawn = toGraph(data, resolveStyles(data, {}), places);
  expect(drawn.mapEdges((_, { label }) => label)).toEqual([
    "part_of",
    "part_of",
  ]);
});

// As one database has a number where another has its text
test.each<[string, object, object]>([
  ["type is 10 and", { type: 10 }, { type: "10" }],
  ["label is 10 and", { label: 10 }, { label: "10" }],
])(
  "an edge whose %s one between the same nodes where it is the text are drawn as one line",
  (_, one, other) => {
    const nodes = ["a", "b"].map((id) => ({ id, label: id }));
    const ends = { source: "a", target: "b" };
    const data = usableData(nodes, [
      { ...ends, ...one },
      { ...ends, ...other },
    ] as GraphEdge[]);
    const places = new Map(data.nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
    expect(data.edges).toHaveLength(2);
    expect(toGraph(data, resolveStyles(data, {}), places).size).toBe(1);
  },
);

test.each([null, undefined])(
  "nodes and edges that are %s, as before they are loaded, are none",
  (none) => {
    expect(usableData(none, none)).toEqual({
      nodes: [],
      edges: [],
      issues: [],
    });
  },
);

test("edges that are no records are told as such, and not as edges whose nodes are missing", () => {
  const given = [7, "a", true] as unknown as GraphEdge[];
  const { edges, issues } = usableData([{ id: "a", label: "A" }], given);
  expect(edges).toEqual([]);
  expect(issues.map(({ kind }) => kind)).toEqual(
    given.map(() => "unusable-edge"),
  );
});

// As a database gives a column that is not set, beside a record that leaves it out
test("an edge whose label and type are null is the one that has none, and is drawn once", () => {
  const nodes = ["a", "b"].map((id) => ({ id, label: id }));
  const edge = { source: "a", target: "b" };
  const unset = { ...edge, label: null, type: null } as unknown as GraphEdge;
  const data = usableData(nodes, [unset, edge]);
  const places = new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
  expect(toGraph(data, resolveStyles(data, {}), places).size).toBe(1);
});

test("a node without a type has no words for it, also where there are words for a type that is named undefined", () => {
  expect(textOfType({ undefined: "Other" }, undefined)).toBeUndefined();
});
