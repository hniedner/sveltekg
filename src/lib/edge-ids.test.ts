// An edge may have an id. It tells two edges apart that are alike in all else, in the drawing and in the search; an id
// that cannot be used, or that another edge had, is told. The graph as text: edge-text.test.ts
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { cleared, edgeGraph, type Named } from "../../test/edge-stage.ts";
import { GraphSearch } from "./index.ts";

afterEach(cleared);

const edge = (more: object = {}, target = "b"): Named => ({
  source: "a",
  target,
  label: "binds",
  ...more,
});

/** The graph, and all that `ondataissue` has heard by the time it is drawn */
async function shown(edges: readonly Named[], props: object = {}) {
  const ondataissue = vi.fn();
  const it = await edgeGraph(edges, { ondataissue, ...props });
  return {
    ...it,
    lines: () => it.sigma.graph.size,
    issues: () =>
      ondataissue.mock.calls.map(
        ([issue]) => issue as { kind: string; edge: unknown },
      ),
  };
}

const bends = ({ sigma }: Awaited<ReturnType<typeof shown>>) =>
  sigma.graph
    .mapEdges((_, drawn) => [drawn.path, drawn.curvature].join(" "))
    .sort();

test.each<[string, object, object]>([
  ["have two ids", { id: "one" }, { id: "two" }],
  ["differ in that one has none", { id: "one" }, {}],
  ["have the number 1 and the text 1", { id: 1 }, { id: "1" }],
])(
  "two edges that %s and are alike in all else are two lines, side by side as parallel edges are",
  async (_, first, second) => {
    const parallel = await shown([edge(), edge({ label: "drives" })]);
    const sideBySide = bends(parallel);
    parallel.leave();
    const it = await shown([edge(first), edge(second)]);
    expect(it.lines()).toBe(2);
    expect(bends(it)).toEqual(sideBySide);
    expect(it.issues()).toEqual([]);
  },
);

// A guard: the very same edge several times is one line, as real data have it
test("edges with the same id, ends, type and label stay one line, and nothing is told of them", async () => {
  const it = await shown([edge({ id: "one" }), edge({ id: "one" })]);
  expect(it.lines()).toBe(1);
  expect(it.issues()).toEqual([]);
});

const LONG = "x".repeat(16_384);

test.each<[string, unknown]>([
  ["an object", { a: 1 }],
  ["a list", ["one"]],
  ["true", true],
  ["a BigInt", 1n],
  ["a text of 16,384 letters", LONG],
])(
  "an id that is %s counts as none: the edge is drawn, and told once with the application's own object",
  async (_, id) => {
    const bad = edge({ id });
    const it = await shown([bad, edge()]);
    await waitFor(() => expect(it.issues()).toHaveLength(1));
    const [issue] = it.issues();
    expect(issue.kind).toBe("unusable-edge-id");
    expect(issue.edge).toBe(bad);
    // Without an id it is the same edge as the other one
    expect(it.lines()).toBe(1);
  },
);

// A guard at the other side of the limit, and for what is no id at all
test.each<[string, unknown]>([
  ["null", null],
  ["undefined", undefined],
  ["a text of 16,383 letters", LONG.slice(1)],
  ["a number", 7],
])(
  "an id that is %s is told to nobody, and the edge is drawn",
  async (_, id) => {
    const it = await shown([edge({ id })]);
    expect(it.lines()).toBe(1);
    expect(it.issues()).toEqual([]);
  },
);

test("an id that another edge had: all are drawn, and each later one is told with the application's own object", async () => {
  const first = edge({ id: "one" });
  const second = edge({ id: "one" }, "c");
  const third = edge({ id: "one", label: "drives" });
  // The first once more is the same line, and no other edge
  const it = await shown([first, second, third, edge({ id: "one" })]);
  expect(it.lines()).toBe(3);
  await waitFor(() => expect(it.issues()).toHaveLength(2));
  const issues = it.issues();
  expect(issues.map(({ kind }) => kind)).toEqual([
    "duplicate-edge-id",
    "duplicate-edge-id",
  ]);
  expect(issues[0].edge).toBe(second);
  expect(issues[1].edge).toBe(third);
});

// A guard: ids are of no account to a layout
test("edges that get other ids, or lose them, are not laid out anew", async () => {
  const layout = vi.fn(
    ({ nodes }: { nodes: readonly { id: string }[] }) =>
      new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 50 * (i % 2) }])),
  );
  const it = await shown([edge({ id: "one" }), edge({ id: "two" })], {
    layout,
  });
  expect(layout).toHaveBeenCalledTimes(1);
  await it.set({ edges: [edge({ id: "three" }), edge()] });
  expect(layout).toHaveBeenCalledTimes(1);
});

test("the search finds two edges that differ in their id alone, and hands out the one that is chosen", async () => {
  const twins = [edge({ id: "one" }), edge({ id: "two" })];
  const onchooseedge = vi.fn();
  render(GraphSearch, {
    nodes: [
      { id: "a", label: "Aorta" },
      { id: "b", label: "Heart" },
    ],
    edges: twins,
    onchoose: () => undefined,
    onchooseedge,
  });
  const field = screen.getByRole("combobox");
  const found = async () => {
    field.focus();
    await fireEvent.input(field, { target: { value: "binds" } });
    const group = screen.getByRole("group", { name: "Edges" });
    return within(group).getAllByRole("option");
  };
  expect(await found()).toHaveLength(2);
  await fireEvent.click((await found())[1]);
  expect(onchooseedge.mock.lastCall![0]).toBe(twins[1]);
});
