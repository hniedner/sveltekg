// The legend on its own: what it lists and says. How its samples look, and with a graph, is
// site/browser/legend.spec.ts.
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { expect, test, vi } from "vitest";
import { unusable } from "../../test/unusable-words.ts";
import {
  GraphLegend,
  type GraphLegendEntry,
  type GraphStyle,
} from "./index.ts";
import { DEFAULT_LEGEND_MESSAGES } from "./messages.ts";

const graphStyle: GraphStyle = {
  nodeTypes: { organ: { color: "#d00000" }, region: { shape: "diamond" } },
  edgeTypes: { part_of: { width: 4 }, is_a: {} },
};

const legend = (name = "Legend") => screen.getByRole("group", { name });
const entries = (name: string) =>
  within(screen.getByRole("list", { name }))
    .getAllByRole("listitem")
    .map((item) => item.textContent.trim());
const button = (list: string, name: string) =>
  within(screen.getByRole("list", { name: list })).getByRole("button", {
    name,
  });
const pressed = (list: string) =>
  within(screen.getByRole("list", { name: list }))
    .getAllByRole("button")
    .map((entry) => [
      entry.textContent.trim(),
      entry.getAttribute("aria-pressed"),
    ]);

test("by default the types the graph's style has a style for, in its order, by their names, as plain text", () => {
  render(GraphLegend, { graphStyle });
  expect(within(legend()).getAllByRole("list")).toHaveLength(2);
  expect(entries("Nodes")).toEqual(["organ", "region"]);
  expect(entries("Edges")).toEqual(["part_of", "is_a"]);
  expect(screen.queryAllByRole("button")).toEqual([]);
});

test("the application chooses the types, their order and their texts", () => {
  render(GraphLegend, {
    graphStyle,
    nodeTypes: ["vessel", "organ"],
    edgeTypes: ["is_a"],
    typeLabels: { node: { organ: "Organ" }, edge: { is_a: "is a" } },
  });
  // vessel has no style and no label: it is listed, by its name
  expect(entries("Nodes")).toEqual(["vessel", "Organ"]);
  expect(entries("Edges")).toEqual(["is a"]);
});

// As the codes of a column, which JavaScript hands over as they are
test("a type that is 0 or false is listed by that, and only what has no type as empty", () => {
  const types = [0, false, "", null, undefined] as unknown as string[];
  render(GraphLegend, { graphStyle, nodeTypes: types, edgeTypes: types });
  const expected = ["0", "false", "(empty)", "(empty)", "(empty)"];
  expect(entries("Nodes")).toEqual(expected);
  expect(entries("Edges")).toEqual(expected);
});

test.each([
  [
    "no edge types in the style",
    { graphStyle: { nodeTypes: { a: {} } } },
    "Nodes",
  ],
  [
    "no node types in the style",
    { graphStyle: { edgeTypes: { a: {} } } },
    "Edges",
  ],
  ["an empty list of node types", { graphStyle, nodeTypes: [] }, "Edges"],
  ["an empty list of edge types", { graphStyle, edgeTypes: [] }, "Nodes"],
])("with %s only the other list is there", (_, props, list) => {
  render(GraphLegend, props);
  expect(screen.getAllByRole("list")).toEqual([
    screen.getByRole("list", { name: list }),
  ]);
});

test.each([
  ["the legend's name", { label: "Legende" }, ["Legende", "Nodes", "Edges"]],
  ["the nodes' name", { nodes: "Knoten" }, ["Legend", "Knoten", "Edges"]],
  ["the edges' name", { edges: "Kanten" }, ["Legend", "Nodes", "Kanten"]],
])("the application replaces %s on its own", (_, messages, names) => {
  render(GraphLegend, { graphStyle, messages });
  const [whole, nodes, edges] = names;
  expect(within(legend(whole)).getByRole("list", { name: nodes })).toBeTruthy();
  expect(within(legend(whole)).getByRole("list", { name: edges })).toBeTruthy();
});

test.each(unusable(DEFAULT_LEGEND_MESSAGES))(
  "%s leave the legend and its lists their own names",
  (_, messages) => {
    render(GraphLegend, { graphStyle, messages });
    const names = (role: string) =>
      ["Legend", "Nodes", "Edges"].filter((name) =>
        screen.queryByRole(role, { name }),
      );
    expect(names("group")).toEqual(["Legend"]);
    expect(names("list")).toEqual(["Nodes", "Edges"]);
  },
);

test("with ontoggle each entry is a button, pressed while its type is shown, each kind on its own", () => {
  render(GraphLegend, {
    nodeTypes: ["organ", "part"],
    edgeTypes: ["part", "is_a"],
    hidden: { node: ["part"], edge: ["is_a"] },
    ontoggle: vi.fn(),
  });
  expect(pressed("Nodes")).toEqual([
    ["organ", "true"],
    ["part", "false"],
  ]);
  expect(pressed("Edges")).toEqual([
    ["part", "true"],
    ["is_a", "false"],
  ]);
});

test("a press tells the application the kind and the type; what it holds hidden is what is shown", async () => {
  const ontoggle = vi.fn();
  const props = { graphStyle, ontoggle, hidden: {} };
  const { rerender } = render(GraphLegend, props);
  await fireEvent.click(button("Nodes", "organ"));
  await fireEvent.click(button("Edges", "is_a"));
  expect(ontoggle.mock.calls).toEqual([
    [{ kind: "node", type: "organ" }],
    [{ kind: "edge", type: "is_a" }],
  ]);
  // The application has not taken them up
  expect(button("Nodes", "organ").getAttribute("aria-pressed")).toBe("true");
  expect(button("Edges", "is_a").getAttribute("aria-pressed")).toBe("true");
  await rerender({ ...props, hidden: { node: ["organ"] } });
  expect(button("Nodes", "organ").getAttribute("aria-pressed")).toBe("false");
  expect(button("Edges", "is_a").getAttribute("aria-pressed")).toBe("true");
});

test("an entry's kind is where the application holds what is hidden, and finds a type's text", async () => {
  const hidden = { node: [] as string[], edge: [] as string[] };
  const labels = { node: { part: "Part" }, edge: { part: "part of" } };
  const said: string[] = [];
  const ontoggle = ({ kind, type }: GraphLegendEntry) => {
    hidden[kind].push(type);
    said.push((labels[kind] as Record<string, string>)[type]);
  };
  const props = { nodeTypes: ["part"], edgeTypes: ["part"], ontoggle };
  const { rerender } = render(GraphLegend, { ...props, typeLabels: labels });
  expect([pressed("Nodes"), pressed("Edges")]).toEqual([
    [["Part", "true"]],
    [["part of", "true"]],
  ]);
  await fireEvent.click(button("Edges", "part of"));
  await rerender({ hidden: { ...hidden } });
  expect([pressed("Nodes"), pressed("Edges")]).toEqual([
    [["Part", "true"]],
    [["part of", "false"]],
  ]);
  expect(said).toEqual(["part of"]);
});

test("a press on an entry sends no form around the legend", async () => {
  const form = document.body.appendChild(document.createElement("form"));
  const sent = vi.fn((event: Event) => event.preventDefault());
  form.addEventListener("submit", sent);
  const ontoggle = vi.fn();
  render(GraphLegend, {
    target: form,
    props: { graphStyle, ontoggle },
  });
  await fireEvent.click(button("Nodes", "organ"));
  expect(ontoggle).toHaveBeenCalledOnce();
  expect(sent).not.toHaveBeenCalled();
  form.remove();
});

test("types named as something every object has are listed, hidden and reported like any other", async () => {
  const ontoggle = vi.fn();
  render(GraphLegend, {
    // Parsed, so that __proto__ is an entry of the object's own
    graphStyle: {
      nodeTypes: JSON.parse(
        '{"__proto__":{},"constructor":{},"toString":{}}',
      ) as NonNullable<GraphStyle["nodeTypes"]>,
    },
    edgeTypes: ["constructor", "__proto__"],
    typeLabels: { node: {}, edge: {} },
    hidden: { node: ["constructor"] },
    ontoggle,
  });
  expect(pressed("Nodes")).toEqual([
    ["__proto__", "true"],
    ["constructor", "false"],
    ["toString", "true"],
  ]);
  expect(pressed("Edges")).toEqual([
    ["constructor", "true"],
    ["__proto__", "true"],
  ]);
  await fireEvent.click(button("Nodes", "__proto__"));
  expect(ontoggle.mock.calls).toEqual([[{ kind: "node", type: "__proto__" }]]);
});

// The samples have no role to find them by: assistive technology is not to see them
const samples = (container: HTMLElement) => [
  ...container.querySelectorAll("svg"),
];

test.each([
  ["a plain list", undefined],
  ["buttons", vi.fn()],
])(
  "as %s, each entry has a sample that assistive technology does not see",
  (_, ontoggle) => {
    const { container } = render(GraphLegend, { graphStyle, ontoggle });
    expect(
      screen
        .getAllByRole("listitem")
        .map((item) => item.querySelectorAll('svg[aria-hidden="true"]').length),
    ).toEqual([1, 1, 1, 1]);
    expect(samples(container)).toHaveLength(4);
  },
);

test("each shape has a sample of its own", () => {
  const shapes = [
    "circle",
    "square",
    "diamond",
    "triangle",
    "octagon",
    "rectangle",
  ] as const;
  const { container } = render(GraphLegend, {
    graphStyle: {
      nodeTypes: Object.fromEntries(shapes.map((shape) => [shape, { shape }])),
    },
  });
  const drawn = samples(container).map((sample) => sample.innerHTML);
  expect(new Set(drawn).size).toBe(shapes.length);
});

test("every class of the legend is the package's, and no element has a style attribute", () => {
  const { container } = render(GraphLegend, {
    graphStyle,
    hidden: { node: ["organ"] },
    ontoggle: vi.fn(),
  });
  const classes = [...container.querySelectorAll("[class]")].flatMap(
    (element) => [...element.classList],
  );
  expect(classes).not.toEqual([]);
  expect(classes.filter((name) => !/^skg(-|$)/.test(name))).toEqual([]);
  expect(container.querySelectorAll("[style]")).toHaveLength(0);
});

test.each([
  ["empty", ""],
  ["missing", undefined as unknown as string],
])("a type whose label is %s goes by its name", (_, organ) => {
  render(GraphLegend, { graphStyle, typeLabels: { node: { organ } } });
  expect(entries("Nodes")).toEqual(["organ", "region"]);
});

test("an entry that has the focus keeps it when the application puts it elsewhere in the list", async () => {
  const props = { nodeTypes: ["a", "b", "c"], ontoggle: vi.fn() };
  const { rerender } = render(GraphLegend, props);
  button("Nodes", "a").focus();
  await rerender({
    ...props,
    nodeTypes: ["b", "c", "a"],
    hidden: { node: ["a"] },
  });
  expect(entries("Nodes")).toEqual(["b", "c", "a"]);
  expect(document.activeElement).toBe(button("Nodes", "a"));
});

// Between the application's update and the moment the legend looks after the focus
test.each([
  ["an entry, another element has got it", "a", "other"],
  ["another element, that has lost it", "other", "nothing"],
])(
  "the legend leaves the focus where it is when it was on %s",
  async (_, first, then) => {
    const other = document.body.appendChild(document.createElement("button"));
    const props = { nodeTypes: ["a", "b"], ontoggle: vi.fn() };
    const { rerender } = render(GraphLegend, props);
    (first === "a" ? button("Nodes", "a") : other).focus();
    const updated = rerender({ ...props, nodeTypes: ["b", "a"] });
    flushSync();
    if (then === "other") other.focus();
    else other.blur();
    await updated;
    await tick();
    expect(document.activeElement).toBe(
      then === "other" ? other : document.body,
    );
    other.remove();
  },
);

test("types that the application lists need no style of the graph", () => {
  render(GraphLegend, { edgeTypes: ["is_a"] });
  expect(entries("Edges")).toEqual(["is_a"]);
  expect(screen.getAllByRole("list")).toHaveLength(1);
});

// As from unchecked data: it could be neither shown nor told apart
test("a listed type of which no text can be made is left out, and the others are listed", () => {
  const listed = [Object.create(null) as string, "is_a"];
  render(GraphLegend, { nodeTypes: listed, edgeTypes: listed });
  expect(entries("Nodes")).toEqual(["is_a"]);
  expect(entries("Edges")).toEqual(["is_a"]);
});

test("a type that is listed twice is there twice", () => {
  render(GraphLegend, { nodeTypes: ["a", "b", "a"] });
  expect(entries("Nodes")).toEqual(["a", "b", "a"]);
});
