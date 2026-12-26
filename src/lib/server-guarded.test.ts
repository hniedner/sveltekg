// @vitest-environment node
// The same on a server, which renders what it is given: records, styles, words and lists from outside are guarded there.
import { render } from "svelte/server";
import { expect, test } from "vitest";
import { throwsAt } from "../../test/odd-records.ts";
import {
  GraphLayoutChooser,
  GraphLegend,
  GraphMenu,
  GraphSearch,
  GraphView,
  type GraphViewProps,
} from "./index.ts";

const NODES = [
  { id: "a", label: "Heart", type: "organ" },
  { id: "b", label: "Aorta", type: "vessel" },
];
const EDGE = { source: "a", target: "b", type: "part_of" };

const markup = (props: object) =>
  render(GraphView, {
    props: {
      ...{ nodes: NODES, edges: [EDGE], label: "Anatomy" },
      ...props,
    } as GraphViewProps,
  }).body;

const TWO = "Graph as text: 2 nodes, 1 edge";

test.each([
  ...["id", "label", "type"].map(
    (field) =>
      [
        `a node's ${field}`,
        { nodes: [throwsAt(NODES[0], field), ...NODES] },
      ] as const,
  ),
  ...["source", "target", "label", "type"].map(
    (field) =>
      [`an edge's ${field}`, { edges: [throwsAt(EDGE, field), EDGE] }] as const,
  ),
])("a server leaves out the record where %s throws", (_, props) => {
  let body = "";
  expect(() => (body = markup(props))).not.toThrow();
  expect(body).toContain(TWO);
});

test.each<[string, object]>([
  [
    "a field of graphStyle",
    { graphStyle: { node: throwsAt({ color: "#111111" }, "color") } },
  ],
  [
    "nodeTypes of graphStyle",
    { graphStyle: throwsAt({ nodeTypes: {} }, "nodeTypes") },
  ],
  [
    "a word of typeLabels",
    { typeLabels: { node: throwsAt({ organ: "Organ" }, "organ") } },
  ],
  ["a word of messages", { messages: throwsAt({ empty: "leer" }, "empty") }],
  ["a layout option", { layoutOptions: throwsAt({}, "direction") }],
  [
    "what nodeStyle answers",
    { nodeStyle: () => throwsAt({ color: "#111111" }, "color") },
  ],
  ["a selected that is no list", { selected: 5 }],
])(
  "a server renders the graph with %s that cannot be read or used",
  (_, props) => {
    let body = "";
    expect(() => (body = markup(props))).not.toThrow();
    expect(body).toContain(TWO);
    expect(body).toContain("Heart, organ");
  },
);

test.each<unknown>([{ error: "x" }, 5, "ab"])(
  "a server takes nodes of %o for none, and edges of it too",
  (value) => {
    let body = "";
    expect(() => (body = markup({ nodes: value, edges: [] }))).not.toThrow();
    expect(body).toContain("No graph to show");
    expect(() => (body = markup({ edges: value }))).not.toThrow();
    expect(body).toContain("Graph as text: 2 nodes, 0 edges");
  },
);

test.each<unknown>([{ error: "x" }, 5])(
  "a server renders the other parts with lists of %o as empty ones",
  (value) => {
    const list = value as never;
    const onchoose = () => undefined;
    expect(() => {
      return render(GraphSearch, { props: { nodes: list, onchoose } }).body;
    }).not.toThrow();
    expect(() => {
      const props = {
        nodeTypes: list,
        edgeTypes: list,
        hidden: { node: list },
      };
      return render(GraphLegend, { props }).body;
    }).not.toThrow();
    expect(() => {
      const props = { layouts: list, layout: undefined, onchoose };
      return render(GraphLayoutChooser, { props }).body;
    }).not.toThrow();
    expect(() => {
      const props = {
        at: undefined,
        items: list,
        label: "",
        onclose: onchoose,
      };
      return render(GraphMenu, { props }).body;
    }).not.toThrow();
  },
);
