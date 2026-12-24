// The types of nodes and edges in words: a style tells them to the eye alone. What the legend calls them is
// GraphLegend.test.ts
import { render, screen, within } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { toGraph } from "./graph.ts";
import { GraphView, type GraphNode, type GraphViewProps } from "./index.ts";
import type { Styles } from "./style.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const nodes = [
  { id: "a", label: "Heart", type: "organ" },
  { id: "b", label: "Chest", type: "region" },
  { id: "c", label: "Aorta", type: "vessel" },
];
const edges = [
  { source: "a", target: "b", type: "part_of" },
  { source: "c", target: "a", type: "part_of", label: "leaves" },
  { source: "c", target: "b", type: "constructor" },
];
const typeLabels = {
  node: { organ: "Organ", region: "Body region" },
  edge: { part_of: "part of" },
};
const props = { nodes, edges, label: "Anatomy", typeLabels };

// Without a drawing the text is open. The words of each entry, without those of its edges
const entries = () => [
  ...document.querySelectorAll<HTMLElement>("details > ul > li"),
];
const named = () =>
  entries().map((entry) => {
    const own = entry.cloneNode(true) as HTMLElement;
    own.querySelector("ul")?.remove();
    return own.textContent.trim();
  });
const relations = () =>
  entries().map((entry) =>
    within(entry)
      .queryAllByText(/:$/)
      .map((heading) => heading.textContent),
  );

test("an entry of the text names the type of its node, in the words for it or by its key", () => {
  const { rerender } = render(GraphView, props);
  expect(named()).toEqual([
    "Heart, Organ",
    "Chest, Body region",
    "Aorta, vessel",
  ]);
  void rerender({ ...props, typeLabels: undefined });
  flushSync();
  expect(named()).toEqual(["Heart, organ", "Chest, region", "Aorta, vessel"]);
});

test("where the entry is a button, its name has the type too", () => {
  render(GraphView, { ...props, onnodeclick: () => {} });
  const button = screen.queryByRole("button", { name: "Heart, Organ" });
  expect(button).not.toBeNull();
});

test("the text names a relation by the edge's label, by the words for its type, or by its key", () => {
  render(GraphView, props);
  expect(relations()).toEqual([
    ["part of:", "leaves, from:"],
    ["part of, from:", "constructor, from:"],
    ["leaves:", "constructor:"],
  ]);
});

test("types that have the same words are one relation in the text", () => {
  render(GraphView, {
    ...props,
    edges: [
      { source: "a", target: "b", type: "part_of" },
      { source: "a", target: "c", type: "PARTOF" },
    ],
    typeLabels: { edge: { part_of: "part of", PARTOF: "part of" } },
  });
  expect(relations()[0]).toEqual(["part of:"]);
});

test.each<[string, (string | undefined)[], string[]]>([
  ["all nodes have one type", ["organ", "organ"], ["Heart", "Chest"]],
  ["no node has a type", [undefined, undefined], ["Heart", "Chest"]],
  ["one has none", ["organ", undefined], ["Heart, Organ", "Chest"]],
])("where %s the text says no type that tells nothing", (_, types, said) => {
  render(GraphView, {
    ...props,
    nodes: types.map((type, i) => ({ ...nodes[i], type })),
    edges: [],
  });
  expect(named()).toEqual(said);
});

test("hiding the nodes of the other types changes no name", () => {
  const showNode = ({ type }: GraphNode) => type === "organ";
  render(GraphView, { ...props, showNode });
  expect(named()).toEqual(["Heart, Organ"]);
});

test("a node without a label is called by the words for its type, also where it is linked to", () => {
  render(GraphView, {
    ...props,
    nodes: [{ id: "a", label: "", type: "organ" }, nodes[1]],
    edges: [{ source: "b", target: "a", type: "part_of" }],
  });
  expect(named()[0]).toBe("Node without a label, Organ");
  expect(within(entries()[1]).getByRole("button").textContent.trim()).toBe(
    "Node without a label, Organ",
  );
});

test("the application's own words for a node are given the words for its type", () => {
  const node = (label: string, type?: string) => `${type}: ${label}`;
  render(GraphView, { ...props, messages: { node } });
  expect(named()[0]).toBe("Organ: Heart");
});

const current = () =>
  document.querySelector(".skg-current")?.getAttribute("aria-label");

test("the button over the current node in the drawing names its type in the words for it", async () => {
  const { change } = await drawnGraph({ ...props, selected: ["a"] });
  expect(current()).toBe("Heart, Organ");
  await change({ typeLabels: undefined });
  expect(current()).toBe("Heart, organ");
});

// What the drawing would write on the edges by the styles it was given last
const written = (styles: Styles) => {
  const places = new Map(nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
  return toGraph({ nodes, edges }, styles, places).mapEdges(
    (_, { label }) => label,
  );
};

test("the drawing writes on an edge its label, the words for its type, or its key, and other words as soon as they come", async () => {
  const { change, create, relabelled } = await drawnWith(props);
  expect(create).toHaveBeenCalledOnce();
  await change({ typeLabels: { edge: { part_of: "belongs to" } } });
  expect(relabelled()).toEqual(["belongs to", "leaves", "constructor"]);
  await change({ typeLabels });
  expect(relabelled()).toEqual(["part of", "leaves", "constructor"]);
  await change({ typeLabels: undefined });
  expect(relabelled()).toEqual(["part_of", "leaves", "constructor"]);
});

async function drawnWith(given: Partial<GraphViewProps<GraphNode>>) {
  const graph = await drawnGraph(given);
  const drawing = graph.create.mock.results[0].value as {
    restyle(styles: Styles): void;
  };
  const restyle = vi.spyOn(drawing, "restyle");
  return {
    ...graph,
    relabelled: () => written(restyle.mock.lastCall![0]),
  };
}
