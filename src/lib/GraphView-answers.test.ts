// A layout of the application's own that answers later, for a graph that has grown.
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph, edges, nodes } from "../../test/drawn-graph.ts";
import type { LayoutFunction } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// The first graph, drawn by a layout whose answers come when they are had to come, and then grown by a node
async function grown() {
  const answers: (() => void)[] = [];
  const layout: LayoutFunction = ({ nodes }) =>
    new Promise((done) =>
      answers.push(() =>
        done(
          new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 100 * i }])),
        ),
      ),
    );
  const answer = async () => {
    answers.splice(0).forEach((each) => each());
    for (let i = 0; i < 9; i += 1) await Promise.resolve();
    flushSync();
  };
  const it = await drawnGraph({ layout });
  await answer();
  it.after(() => it.graph.flyTo("c"));
  await it.change({
    nodes: [...nodes, { id: "d", label: "Lung" }],
    edges: [...edges, { source: "d", target: "c", type: "part_of" }],
  });
  const settle = () => {
    while (it.waiting()) it.frame(1000);
  };
  settle();
  it.since();
  return { ...it, answer, settle };
}

test("the answer is taken up: the nodes come to where it has them", async () => {
  const it = await grown();
  await it.answer();
  it.settle();
  expect(it.spot("d")).toEqual({ x: 300, y: 300 });
});

// The size of the view is not at rest, so the flight counts as one that nobody has seen
test("the answer leaves the view where it was sent: the graph is not shown whole again", async () => {
  const it = await grown();
  await it.answer();
  it.settle();
  expect(it.since().filter((asked) => asked === "fit")).toEqual([]);
});
