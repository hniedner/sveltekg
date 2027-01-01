// The lines that the application chooses and points at, as the drawing is told them, and pointing while nodes move. The
// drawing library is a fake. Nodes that are marked: marking.test.ts
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { clickable, marking } from "./marking.ts";
import { resolveStyles } from "./style.ts";
import type { GraphData } from "./data.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const data = {
  nodes: ["a", "b", "c"].map((id) => ({ id, label: id })),
  edges: [
    { id: "ab", source: "a", target: "b" },
    { id: "bc", source: "b", target: "c" },
    { source: "c", target: "a" },
  ],
};

function stage(isTold = true) {
  const keys = new Keys();
  const places = new Map(data.nodes.map(({ id }, x) => [id, { x, y: 0 }]));
  const drawnOf = (of: GraphData) =>
    toGraph(of, resolveStyles(of, {}), places, keys);
  let graph = drawnOf(data);
  // Of each line that the drawing has, by its id
  const states = new Map<string, object>();
  const setEdgeState = (key: string, state: object) => {
    const id = String(graph.getEdgeAttribute(key, "edge").id);
    states.set(id, { ...states.get(id), ...state });
  };
  const events = () => new EventEmitter();
  const camera = Object.assign(events(), { isAnimating: () => false });
  const [mouse, fingers, container] = [events(), events(), new EventTarget()];
  const sigma = Object.assign(events(), {
    getGraph: () => graph,
    getCamera: () => camera,
    getMouseCaptor: () => mouse,
    getTouchCaptor: () => fingers,
    getContainer: () => container,
    setNodeState: () => undefined,
    setEdgeState,
  });
  const named: string[][] = [];
  const lines = (all: readonly string[]) =>
    void named.push(
      all.map((key) => String(graph.getEdgeAttribute(key, "edge").id)),
    );
  const { marks, pointed } = marking(
    sigma as unknown as Parameters<typeof marking>[0],
    keys,
    (key) => graph.getNodeAttribute(key, "node"),
    { mark: () => undefined, hover: () => undefined },
    { current: () => undefined, ...(isTold && { lines }) },
  );
  const heard: (string | undefined)[] = [];
  const at = { x: 1, y: 1 };
  return {
    ...{ marks, pointed, states },
    /** Which lines were to have their labels, the last time */
    named: () => named.at(-1),
    hearNodes: () => marks.onPoint((node) => void heard.push(node?.id)),
    hearLines: () => pointed.onPointLine((edge) => void heard.push(edge?.id)),
    /** The pointer comes over a node or a line */
    over: (name: "enterNode" | "enterEdge", id: string) => {
      const key =
        name === "enterNode"
          ? keys.of(id)
          : graph.findEdge((_, { edge }) => edge.id === id)!;
      mouse.emit("mousemove", at);
      // The pointer rests while pictures are drawn: what comes under it now comes by itself
      for (let i = 0; i < 6; i += 1) sigma.emit("afterRender");
      sigma.emit(name, { node: key, edge: key, event: at });
    },
    told: async () => {
      await vi.advanceTimersByTimeAsync(1000);
      return heard.splice(0);
    },
    show: (now: GraphData) => {
      states.clear();
      graph = drawnOf(now);
      pointed.shown(false, now.edges);
    },
  };
}

test("lines have the cursor of what can be clicked while somebody asks for it, and are styled anew only then", () => {
  const redraw = vi.fn();
  const { cursor, offered } = clickable(redraw);
  const after = (now: boolean) => {
    offered.setClickableLines(now);
    return [cursor(), redraw.mock.calls.length];
  };
  expect(cursor()).toBe("");
  expect(after(false)).toEqual(["", 0]);
  expect(after(true)).toEqual(["pointer", 1]);
  expect(after(true)).toEqual(["pointer", 1]);
  expect(after(false)).toEqual(["", 2]);
});

const picked = { selected: true };

test("the chosen lines and the pointed one look so and are to have their labels, that one first, until others are chosen", () => {
  const { marks, states, named } = stage();
  marks.markLines(["ab"], "bc");
  expect(Object.fromEntries(states)).toEqual({
    ab: picked,
    bc: { pointed: true },
  });
  expect(named()).toEqual(["bc", "ab"]);
  marks.markLines([], undefined);
  const rest = { selected: false, pointed: false };
  expect(Object.fromEntries(states)).toEqual({ ab: rest, bc: rest });
  expect(named()).toEqual([]);
});

test("lines are marked also where nothing writes their labels", () => {
  const { marks, states } = stage(false);
  marks.markLines(["ab"], undefined);
  expect(Object.fromEntries(states)).toEqual({ ab: picked });
});

test("the lines that are chosen are marked in another graph too, also where one of them is gone from it", () => {
  const { marks, states, named, show } = stage();
  marks.markLines(["ab", "bc"], undefined);
  show({ nodes: data.nodes, edges: [data.edges[1]] });
  expect(Object.fromEntries(states)).toEqual({
    bc: { selected: true, pointed: false },
  });
  expect(named()).toEqual(["bc"]);
});

test.each([
  ["a node", "enterNode", "b"],
  ["a line", "enterEdge", "ab"],
] as const)(
  "%s under the pointer is told of where nothing has moved",
  async (_, event, id) => {
    const { hearNodes, hearLines, over, told } = stage();
    hearNodes();
    hearLines();
    await told();
    over(event, id);
    expect(await told()).toContain(id);
  },
);

test.each([
  ["another graph is drawn with its nodes on their way", "shown"],
  ["the nodes are on their way", "moved"],
] as const)(
  "a node that passes under the pointer while %s is not told of",
  async (_, way) => {
    const { hearNodes, pointed, over, told } = stage();
    hearNodes();
    await told();
    pointed[way](true, []);
    over("enterNode", "b");
    expect(await told()).toEqual([]);
    pointed.moved(false);
    await told();
    over("enterNode", "c");
    expect(await told()).toContain("c");
  },
);
