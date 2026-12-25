// What strangers' data and a database's own values can be, where the types of the package say otherwise.
import { fireEvent, render, screen } from "@testing-library/svelte";
import { expect, test } from "vitest";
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
import { written } from "./label-text.ts";
import { textOfType } from "./type-labels.ts";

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

test.each([5n, [[["a"]]], Symbol("a")])(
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

test("names that differ only in how a letter with an accent is made up have their ids in the search", async () => {
  render(GraphSearch, {
    nodes: [
      { id: "x1", label: "Jos\u00e9" },
      { id: "x2", label: "Jose\u0301" },
    ],
    onchoose: () => undefined,
  });
  await fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "jos" },
  });
  expect(textsOf("[role=option] small")).toEqual(["(x1)", "(x2)"]);
});

test("a name after very many characters that are not seen is read where it is cut", () => {
  expect(written(`${"\u200B ".repeat(300)}Mallory`)).toBe("Mallory");
  expect(written(`\u200B${"x".repeat(300)}`)).toBe(`${"x".repeat(199)}…`);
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
