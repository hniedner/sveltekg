// What README.md and docs/guide.md tell an adopter to do, and what they say then happens: the pieces of that advice
// that no other test holds. Each test names its words and fails when the documents no longer have them
import { fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { textOf } from "../../test/doc-blocks.ts";
import { drawings, drawnGraph, edges, nodes } from "../../test/drawn-graph.ts";
import {
  GraphSearch,
  GraphView,
  type GraphNode,
  type GraphViewProps,
} from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const flat = (text: string) => text.replace(/\s+/g, " ");

/** The guide still says so: other words are other advice, to be tested as they then stand */
function says(words: string): void {
  expect(flat(textOf("docs/guide.md"))).toContain(words);
}

const nodeStyle = () => ({ size: 9 });
const graphStyle = { node: { size: 9 } };
const edgeStyle = () => ({ width: 2 });

test.each([
  ["nodes", { nodes }, { nodes: [...nodes] }],
  ["edges", { edges }, { edges: [...edges] }],
])(
  "another array of %s is other data, shown again; the same one is not",
  async (_, same, other) => {
    says("Another array is other data. Keep one array while the data stays");
    const { change, since } = await drawnGraph();
    since();
    await change(same);
    expect(since()).toEqual([]);
    await change(other);
    expect(since().join()).toContain("show a b c");
  },
);

// What the guide says the same of, by its own list of them
const ALIKE =
  /Another array is other data\..*?The same holds for (.*?)\. /.exec(
    flat(textOf("docs/guide.md")),
  )![1];

type Props = Partial<GraphViewProps<GraphNode>>;

const LOOKS: Record<string, [Props, () => Props]> = {
  graphStyle: [{ graphStyle }, () => ({ graphStyle: { ...graphStyle } })],
  nodeStyle: [{ nodeStyle }, () => ({ nodeStyle: () => ({ size: 9 }) })],
  edgeStyle: [{ edgeStyle }, () => ({ edgeStyle: () => ({ width: 2 }) })],
  layoutOptions: [
    { layoutOptions: { direction: "LR" as const } },
    () => ({ layoutOptions: { direction: "LR" as const } }),
  ],
};

const NAMED = Object.entries(LOOKS).filter(
  ([name]) =>
    ALIKE.includes(`\`${name}\``) ||
    (name.endsWith("Style") && ALIKE.includes("functions that answer")),
);

test.each(NAMED)(
  "another %s that says the same is another, and the graph is gone through again",
  async (_, [one, other]) => {
    const { change, styled, since } = await drawnGraph(one);
    const before = styled();
    since();
    await change(one);
    expect([styled() === before, since()]).toEqual([true, []]);
    await change(other());
    expect([styled() === before, since()]).not.toEqual([true, []]);
  },
);

test("places of the application's own that change in other fields are taken up by relayout()", async () => {
  says(
    "when only other fields of yours have changed, such as places from a server, call `relayout()`",
  );
  const at = (x: number) =>
    nodes.map((node, index) => ({ ...node, data: { x: x * index } }));
  const layout = vi.fn(
    ({ nodes }: { nodes: readonly GraphNode[] }) =>
      new Map(
        nodes.map((node) => [
          node.id,
          { ...(node.data as { x: number }), y: 0 },
        ]),
      ),
  );
  const { change, graph, after, spot } = await drawnGraph({
    nodes: at(1),
    layout,
  });
  await change({ nodes: at(5) });
  expect([layout.mock.calls.length, spot("c")!.x]).toEqual([1, 2]);
  after(() => graph.relayout());
  expect([layout.mock.calls.length, spot("c")!.x]).toEqual([2, 10]);
});

test("a selected node and a spotlit one that are hidden are passed over, and marked again when they are back", async () => {
  says("is passed over, and is marked again when it is back");
  const { change, marked } = await drawnGraph({
    selected: ["b"],
    spotlight: "b",
  });
  const both = { selected: ["b"], muted: ["c"] };
  expect(marked()).toMatchObject(both);
  await change({ showNode: (node) => node.id !== "b" });
  expect(marked()).toMatchObject({ selected: [], muted: [] });
  await change({ showNode: () => true });
  expect(marked()).toMatchObject(both);
});

test("relayout() in the same step as another data set lays it out as if it were the first", async () => {
  says("Call `relayout()` in the same step as you hand it in");
  const next = {
    nodes: [...nodes.slice(0, 2), { id: "d", label: "Lung" }],
    edges: [{ source: "d", target: "b" }],
  };
  const layout = "hierarchy";
  const places = (spot: (id: string) => object | undefined) =>
    next.nodes.map(({ id }) => ({ ...spot(id) }));
  const first = await drawnGraph({ ...next, layout });
  const expected = places(first.spot);
  first.leave();
  const { change, graph, spot } = await drawnGraph({ layout });
  const changed = change(next);
  graph.relayout();
  await changed;
  flushSync();
  expect(places(spot)).toEqual(expected);
});

test("a drawing that could not be loaded is not tried again by itself, and is when the component is mounted anew", async () => {
  says(
    "is not tried again by itself. It is when the component is mounted anew",
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
  const stage = await drawings();
  const real = stage.create.getMockImplementation()!;
  stage.create.mockImplementationOnce(() => {
    throw new Error("the network failed for a moment");
  });
  const props = { nodes, edges, label: "Anatomy" };
  const view = render(GraphView, props);
  expect(await screen.findByText("The graph could not be drawn.")).toBeTruthy();
  await view.rerender({ ...props, nodes: [...nodes] });
  expect(stage.create).toHaveBeenCalledTimes(1);
  view.unmount();
  stage.create.mockImplementation(real);
  render(GraphView, props);
  await stage.loaded();
  expect(stage.made()).toBe(1);
});

test("a search finds what is in the nodes it is given: hidden ones too, unless they are filtered out", async () => {
  says(
    "where `showNode` hides some in the graph, pass them `nodes.filter(isShown)`",
  );
  const isShown = (node: GraphNode) => node.id !== "b";
  const found = async (given: GraphNode[]) => {
    const view = render(GraphSearch, { nodes: given, onchoose: () => {} });
    const field = screen.getByRole("combobox");
    field.focus();
    await fireEvent.input(field, { target: { value: "organ" } });
    const options = screen.queryAllByRole("option").length;
    view.unmount();
    return options;
  };
  expect(await found(nodes)).toBe(1);
  expect(await found(nodes.filter(isShown))).toBe(0);
});

test("a predicate that does not answer at once costs the graph, and not the page", () => {
  says("With any other answer nothing of the graph is shown");
  const showNode = (() => Promise.resolve(true)) as unknown as () => boolean;
  render(GraphView, {
    ...{ nodes, edges, label: "Anatomy", showNode },
    ondataissue: () => undefined,
  });
  expect(screen.getByText("This graph cannot be shown.")).toBeTruthy();
});

// The sides of the heart, on the screen, that the sentence under the table names for the organ
const sides = () =>
  /Both of these draw the organ (.*?)\./.exec(
    flat(textOf("docs/guide.md")),
  )![1];

const DIRECTIONS = textOf("docs/guide.md")
  .split("\n")
  .filter((line) => /^\| (heart is|organ has)/.test(line))
  .flatMap((line) => {
    const [, , source, target, directions] = line
      .split("|")
      .map((cell) => [...cell.matchAll(/`(\w+)`/g)].map(([, word]) => word));
    return directions.map((direction) => [source[0], target[0], direction]);
  });

test("the guide's table of directions has its five ways", () => {
  expect(DIRECTIONS).toHaveLength(5);
});

test.each(DIRECTIONS)(
  "an edge from %s to %s with direction %s draws the organ on a side of the heart that the guide names",
  async (source, target, direction) => {
    const { spot } = await drawnGraph({
      nodes: ["heart", "organ"].map((id) => ({ id, label: id })),
      edges: [{ source, target }],
      layout: "hierarchy",
      layoutOptions: { direction: direction as "auto" },
    });
    const [organ, heart] = [spot("organ")!, spot("heart")!];
    const side = organ.y > heart.y ? "above" : organ.x < heart.x ? "left" : "?";
    expect(sides()).toContain(side);
  },
);
