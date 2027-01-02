// What a layout is asked where the drawing takes the height of its content. What is seen then:
// site/browser/content-height.spec.ts
import { waitFor } from "@testing-library/svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import type { GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const nodes = ["a", "b", "c"].map((id) => ({
  ...{ id, label: `${id} with a name`, type: "term" },
}));
const edges = [
  { source: "a", target: "b" },
  { source: "a", target: "c" },
];
const boxed = { nodeTypes: { term: { box: {} } } };

// The size of the element changes, and stays so
async function resized(
  props: Partial<GraphViewProps>,
  [width, height]: [number, number],
) {
  const it = await drawnGraph(
    { nodes, edges, layout: "hierarchy", ...props },
    { view: { width: 1000, height: 400 } },
  );
  // What boxes need is loaded first
  await waitFor(() => expect(it.shown()).toHaveLength(3));
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return it.after(() => {
    it.resize(width, height);
    vi.advanceTimersByTime(1000);
    it.frame();
    it.frame();
  });
}

test.each<[string, Partial<GraphViewProps>, [number, number], string[]]>([
  [
    "its own height, a graph with boxes is not laid out again",
    { height: "content", graphStyle: boxed },
    [1000, 640],
    [],
  ],
  [
    "another width, it is",
    { height: "content", graphStyle: boxed },
    [300, 400],
    ["show a b c", "fit"],
  ],
  [
    "another height, a graph without a box is as without the prop",
    { height: "content" },
    [1000, 640],
    ["show a b c", "fit"],
  ],
  [
    "another height, a graph without the prop is laid out for that",
    { graphStyle: boxed },
    [1000, 640],
    ["show a b c", "fit"],
  ],
])("when the element gets %s", async (_, props, size, heard) => {
  expect(await resized(props, size)).toEqual(heard);
});

test("a word that is none counts as none", async () => {
  const height = "contents" as unknown as "content";
  const heard = await resized({ height, graphStyle: boxed }, [1000, 640]);
  expect(heard).toEqual(["show a b c", "fit"]);
});

test.each<[string, Partial<GraphViewProps>, string[]]>([
  ["of a graph without a box does nothing", {}, []],
  [
    "of a graph with boxes lays it out for that",
    { graphStyle: boxed },
    ["show a b c", "fit"],
  ],
])("the prop switched on and off %s", async (_, props, heard) => {
  const all = { nodes, edges, layout: "hierarchy", ...props } as const;
  const it = await drawnGraph(all);
  await waitFor(() => expect(it.shown()).toHaveLength(3));
  expect(it.after(() => it.set({ height: "content" }))).toEqual(heard);
  expect(it.after(() => it.set({ height: undefined }))).toEqual(heard);
});
