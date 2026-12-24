// Data that nobody has checked, as from JSON: one odd record, number or answer costs itself, is told, and leaves the rest
// of the graph as it is. Without WebGL2 the text says what is drawn.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { graph } from "../../test/graphs.ts";
import { findNodes } from "./find.ts";
import GraphSearch from "./GraphSearch.svelte";
import GraphView from "./GraphView.svelte";
import { Requests } from "./layout/request.ts";
import { layOut } from "./layout/layout.ts";
import { optionsOf } from "./stage.ts";
import { resolveStyles } from "./style.ts";
import type { DataIssue, GraphEdge, GraphNode } from "./types.ts";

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
])("of the nodes %s is left out and told", async (_, node) => {
  const { summary, told } = await shown([node, ...GOOD.nodes], GOOD.edges);
  expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(told).toEqual([{ kind: "unusable-node", node }]);
});

test.each<[string, unknown]>([
  ["null", null],
  ["one whose source has no text", { source: TEXTLESS, target: "a" }],
  ["one whose label has no text", { ...GOOD.edges[0], label: TEXTLESS }],
  ["one whose type has no text", { ...GOOD.edges[0], type: TEXTLESS }],
])("of the edges %s is left out and told", async (_, edge) => {
  const { summary, told } = await shown(GOOD.nodes, [edge, ...GOOD.edges]);
  expect(summary).toBe("Graph as text: 2 nodes, 1 edge");
  expect(told).toEqual([{ kind: "unusable-edge", edge }]);
});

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
  "a node's %s of more than 1,000 pixels is not used, and told",
  (field) => {
    const node = GOOD.nodes[0];
    const styled = (value: number) =>
      resolveStyles(GOOD, {
        nodeStyle: ({ id }) => (id === "a" ? { [field]: value } : undefined),
      });
    expect(styled(1000).nodes[0][field]).toBe(1000);
    for (const value of [1001, 1e4, 1e308]) {
      const { nodes, issues } = styled(value);
      expect(nodes[0]).toEqual(styled(0.5).nodes[1]);
      expect(issues).toEqual([
        { kind: "unusable-style", field, value, of: node },
      ]);
    }
  },
);

test("an edge's width of more than 1,000 pixels is not used, and told", () => {
  const { edges, issues } = resolveStyles(GOOD, {
    edgeStyle: () => ({ width: 1e307 }),
  });
  expect(edges).toEqual(resolveStyles(GOOD, {}).edges);
  expect(issues).toHaveLength(1);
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

test.each(["false", {}, Promise.resolve(false)])(
  "a showNode that answers %o is refused",
  (answer) => {
    expect(() =>
      render(GraphView, {
        ...{ ...GOOD, label: "Anatomy" },
        showNode: () => answer as boolean,
      }),
    ).toThrow(/showNode/);
  },
);

// U+202E has all after it read from right to left
const TURNED = "ab\u202Edef";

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
  for (const option of options)
    expect(option.querySelector("bdi")!.textContent).toBe(TURNED);
});

test("in the text a relation or a name that turns the direction of reading keeps that to itself", async () => {
  await shown(
    [{ id: "a", label: TURNED }, GOOD.nodes[1]],
    [{ ...GOOD.edges[0], label: TURNED }],
  );
  const isolated = [...document.querySelectorAll("details bdi")].map(
    ({ textContent }) => textContent,
  );
  expect(isolated.filter((text) => text.includes(TURNED)).length).toBe(3);
});

test("names that look the same have their ids beside them in the search, and one that shows nothing is its id", async () => {
  const { container } = render(GraphSearch, {
    nodes: [
      { id: "x1", label: "Anna" },
      { id: "x2", label: "Anna\u200B" },
      { id: "x3", label: "\u200B \u2060" },
    ],
    onchoose: () => undefined,
  });
  await fireEvent.input(screen.getByRole("combobox"), {
    target: { value: "x" },
  });
  const texts = [...container.querySelectorAll("[role=option]")].map(
    ({ textContent }) => textContent.replace(/\s+/g, " ").trim(),
  );
  expect(texts).toEqual(["Anna (x1)", "Anna\u200B (x2)", "x3"]);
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
