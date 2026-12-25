// The node that is pointed at, on its way from the drawing to the application and back. Which one that is:
// pointing.test.ts; with a real mouse: site/browser/pointing.spec.ts
import { render } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { SvelteMap } from "svelte/reactivity";
import { afterEach, expect, test, vi } from "vitest";
import {
  drawings,
  drawnGraph,
  edges,
  loadingGraph,
  nodes,
} from "../../test/drawn-graph.ts";
import MapHost from "../../test/MapHost.svelte";
import type { GraphNode } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const [heart, organ] = nodes;

async function pointed(...asks: Parameters<typeof drawnGraph>) {
  const onnodepoint = vi.fn<(node: GraphNode | undefined) => void>();
  const [props, on] = asks;
  const it = await drawnGraph({ ...props, onnodepoint }, on);
  /** What was told since the last look */
  const told = () => onnodepoint.mock.calls.splice(0).map(([node]) => node);
  return { ...it, told, onnodepoint };
}

test("the application is handed its own node object, and undefined for none", async () => {
  const { point, told } = await pointed();
  expect(told()).toEqual([]);
  point(heart);
  const [node] = told();
  expect(node).toBe(heart);
  point(undefined);
  expect(told()).toEqual([undefined]);
});

test("without the callback the drawing tells nobody, and once there is one it is told", async () => {
  const { point, change } = await drawnGraph();
  expect(point(heart)).toBe(false);
  const onnodepoint = vi.fn();
  await change({ onnodepoint });
  expect(point(heart)).toBe(true);
  expect(onnodepoint.mock.calls).toEqual([[heart]]);
});

test("another callback takes over without a word to either", async () => {
  const { point, change, told } = await pointed();
  point(heart);
  told();
  const other = vi.fn();
  await change({ onnodepoint: other });
  expect(told()).toEqual([]);
  expect(other).not.toHaveBeenCalled();
  point(organ);
  expect(other.mock.calls).toEqual([[organ]]);
});

test("a callback that selects the node, puts it in the spotlight and points at it hears nothing of that", async () => {
  const { point, change, given, marked, onnodepoint } = await pointed();
  const last: Promise<void>[] = [];
  onnodepoint.mockImplementation((node) => {
    const id = node?.id;
    const selected = id === undefined ? [] : [id];
    last.push(change({ selected, spotlight: id, pointedNode: id }));
  });
  point(heart);
  await Promise.all(last);
  expect(given()).toBe("a");
  expect(marked().selected).toEqual(["a"]);
  point(undefined);
  await Promise.all(last);
  expect(given()).toBeUndefined();
  expect(onnodepoint.mock.calls).toEqual([[heart], [undefined]]);
});

test("a node that is pointed at from outside is told to the drawing, and to one that takes its place", async () => {
  const { change, given, loaded, told } = await pointed({ pointedNode: "b" });
  expect(given()).toBe("b");
  await change({ pointedNode: "c" });
  expect(given()).toBe("c");
  await change({ nodes: [] });
  await change({ nodes });
  await loaded(2);
  expect(given()).toBe("c");
  await change({ pointedNode: undefined });
  expect(given()).toBeUndefined();
  expect(told()).toEqual([]);
});

// The drawing tells in a task of its own, which may come before the view has seen to the change
test("a node that is pointed at just as the callback is taken away is told to nobody, and nothing fails", async () => {
  const stage = await drawings();
  const onnodepoint = vi.fn();
  // The application's own state, which the view reads as it is by then
  const state = new SvelteMap([["onnodepoint", onnodepoint]]);
  render(MapHost, {
    ...{ nodes, edges, label: "Anatomy", layout: "grid" },
    get onnodepoint() {
      return state.get("onnodepoint");
    },
  });
  await stage.loaded();
  state.delete("onnodepoint");
  stage.point(heart);
  expect(onnodepoint).not.toHaveBeenCalled();
  flushSync();
  expect(stage.point(organ)).toBe(false);
});

type Pointed = Awaited<ReturnType<typeof pointed>>;
test.each<[string, (it: Pointed) => unknown]>([
  ["is taken away by the browser", ({ events }) => events().onLost()],
  ["has no nodes any more", ({ change }) => change({ nodes: [] })],
  ["leaves the page", ({ leave }) => leave()],
])("none is told, once, when the drawing %s", async (_, act) => {
  const it = await pointed();
  it.point(heart);
  it.told();
  await act(it);
  flushSync();
  expect(it.told()).toEqual([undefined]);
});

test("none is told while the nodes are arranged out of sight", async () => {
  const onnodepoint = vi.fn();
  const { loaded, point } = await loadingGraph(
    { layout: "force", onnodepoint },
    { still: true },
  );
  await loaded();
  expect(point(heart)).toBe(false);
  expect(onnodepoint).not.toHaveBeenCalled();
});
