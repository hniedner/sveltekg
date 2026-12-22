// What the view goes with while the nodes move. The camera is a fake; that it moves the picture is for the browser specs.
import { expect, test } from "vitest";
import { Keys, toGraph } from "./graph.ts";
import { resolveStyles } from "./style.ts";
import { view } from "./view.ts";

const data = { nodes: [{ id: "a", label: "" }], edges: [] };
const start = new Map([["a", { x: 1, y: 2 }]]);
const later = new Map([["a", { x: 5, y: 6 }]]);

function viewed(ratio = 1) {
  const keys = new Keys();
  const graph = toGraph(data, resolveStyles(data, {}), start, keys);
  const heard: string[] = [];
  const seen: Parameters<typeof view>[0] = {
    getGraph: () => graph,
    graphToFramedGraph: ({ x, y }) => ({ x, y }),
    setCustomBBox: (box) => heard.push(`box from ${box.x[0]}`),
    refresh: () => undefined,
    getCamera: () => ({
      ratio,
      cancelAnimation: () => heard.push("stop"),
      setState: (to) => heard.push(`jump to ${to.x} at ${to.ratio}`),
      animate: (to) => heard.push(`glide to ${to.x} at ${to.ratio}`),
    }),
  };
  const it = view(seen, keys);
  /** What was heard since the last look */
  const since = () => heard.splice(0);
  return { it, since };
}

test("at first it goes with nothing", () => {
  const { it, since } = viewed();
  it.follow(later);
  expect(since()).toEqual([]);
});

test("once the graph is shown whole, it stays whole while the nodes move", () => {
  const { it, since } = viewed();
  it.fit(start);
  expect(since()).toEqual(["box from 1", "stop", "jump to 0.5 at 1"]);
  it.follow(later);
  expect(since()).toEqual(["box from 5", "stop", "jump to 0.5 at 1"]);
});

test.each([
  ["jumpTo", ["stop", "jump to 1 at 0.5"]],
  ["glideTo", ["glide to 1 at 0.5"]],
] as const)("after %s it goes with the node", (method, first) => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it[method]("a");
  expect(since()).toEqual(first);
  it.follow(later);
  // As close to the graph as it is by then
  expect(since()).toEqual(["box from 5", "stop", "jump to 5 at 0.5"]);
});

test("a view that is closer already stays as close", () => {
  const { it, since } = viewed(0.1);
  it.jumpTo("a");
  expect(since()).toEqual(["stop", "jump to 1 at 0.1"]);
});

test("a zoom by the user leaves it to them, and goes on", () => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it.leave();
  it.follow(later);
  expect(since()).toEqual([]);
});

test("released, it stops and goes with nothing until it is sent somewhere again", () => {
  const { it, since } = viewed();
  it.fit(start);
  since();
  it.release();
  expect(since()).toEqual(["stop"]);
  it.follow(later);
  expect(since()).toEqual([]);
  it.fit(later);
  since();
  it.follow(start);
  expect(since()).toEqual(["box from 1", "stop", "jump to 0.5 at 1"]);
});
