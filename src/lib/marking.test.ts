// What the application marks and points at, as the drawing is told it. The drawing library and what draws over it are
// fakes. What a marked node looks like: site/browser/interaction.spec.ts
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { marking } from "./marking.ts";
import { marksOf } from "./states.ts";
import { resolveStyles } from "./style.ts";
import type { GraphNode } from "./types.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

// The second edge is there twice
const data = {
  nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id })),
  edges: [
    { source: "a", target: "b" },
    { source: "c", target: "d" },
    { source: "c", target: "d" },
  ],
};

function stage() {
  const keys = new Keys();
  const places = new Map(data.nodes.map(({ id }, x) => [id, { x, y: 0 }]));
  const graph = toGraph(data, resolveStyles(data, {}), places, keys);
  const idOf = (key: string) => graph.getNodeAttribute(key, "node").id;
  const nodes = new Map<string, object>();
  const edges: boolean[] = [];
  const events = () => new EventEmitter();
  const camera = Object.assign(events(), { isAnimating: () => false });
  const [mouse, fingers, container] = [events(), events(), new EventTarget()];
  const sigma = Object.assign(events(), {
    getGraph: () => graph,
    getCamera: () => camera,
    getMouseCaptor: () => mouse,
    getTouchCaptor: () => fingers,
    getContainer: () => container,
    // As the library has it: a state is added to what the thing has
    setNodeState: (key: string, state: object) =>
      void nodes.set(idOf(key), { ...nodes.get(idOf(key)), ...state }),
    setEdgeState: (key: string, { muted }: { muted: boolean }) =>
      void (edges[Number(key)] = muted),
  });
  let marked: string[] = [];
  let hovered: string[] = [];
  let current: string | undefined;
  const { marks } = marking(
    sigma as unknown as Parameters<typeof marking>[0],
    keys,
    (key) => graph.getNodeAttribute(key, "node"),
    {
      mark: (all) => (marked = all.map(idOf)),
      hover: (...all) => (hovered = all.map(idOf)),
    },
    { current: (key) => (current = key === undefined ? key : idOf(key)) },
  );
  const heard: (string | undefined)[] = [];
  const hear = () =>
    marks.onPoint((node: GraphNode | undefined) => void heard.push(node?.id));
  return {
    ...{ marks, nodes, edges, hear },
    /** Of the labels: the node the keyboard is on */
    current: () => current,
    /** The nodes that are told from a crowd, as marked and as hovered */
    singles: () => ({ marked, hovered }),
    /** What was told of by the time all is at rest */
    told: async () => {
      await vi.advanceTimersByTimeAsync(1000);
      return heard.splice(0);
    },
  };
}

test("the drawn nodes and edges have the application's states, and the selected and spotlit nodes are told from a crowd", () => {
  const { marks, nodes, edges, singles } = stage();
  marks.mark(...marksOf(data, { selected: ["d"], spotlight: "a" }));
  const rest = { selected: false, spotlit: false, muted: false };
  expect(Object.fromEntries(nodes)).toEqual({
    a: { ...rest, spotlit: true },
    b: rest,
    c: { ...rest, muted: true },
    d: { ...rest, selected: true, muted: true },
  });
  expect(edges).toEqual([false, true]);
  expect(singles().marked).toEqual(["a", "d"]);
});

test("the node the keyboard is on has the label and is heard of as pointed at, until there is none", async () => {
  const { marks, hear, told, current } = stage();
  hear();
  marks.current("b");
  expect(current()).toBe("b");
  expect(await told()).toEqual(["b"]);
  marks.current(undefined);
  expect(current()).toBeUndefined();
  expect(await told()).toEqual([undefined]);
});

test("a node pointed at from outside looks so and is told from a crowd, and is told to nobody", async () => {
  const { marks, hear, told, nodes, singles } = stage();
  hear();
  marks.point("c");
  expect(await told()).toEqual([]);
  expect(nodes.get("c")).toEqual({ pointed: true });
  expect(singles().hovered).toEqual(["c"]);
});
