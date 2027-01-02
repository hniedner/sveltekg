// The events of a drag in the order in which the drawing library tells them. With the library itself:
// site/browser/interaction.spec.ts
import { EventEmitter } from "node:events";
import { DirectedGraph } from "graphology";
import { expect, test, vi } from "vitest";
import { listenToDrags } from "./drawing-events.ts";
import type { DrawingEvents } from "./drawing-types.ts";
import type { DrawnGraph } from "./graph.ts";

function graphOf(...keys: string[]): DrawnGraph {
  const graph = new DirectedGraph();
  for (const key of keys) graph.addNode(key);
  return graph as unknown as DrawnGraph;
}

function setup(isTaken = true) {
  const [sigma, mouse, fingers] = [1, 2, 3].map(() => new EventEmitter());
  const shown = graphOf("0", "1");
  // What the library's graph has when it is given another
  let left: string[] = [];
  const next = listenToDrags(
    Object.assign(sigma, {
      getGraph: () => shown,
      setGraph: () => (left = shown.nodes()),
      getMouseCaptor: () => mouse,
      getTouchCaptor: () => fingers,
      viewportToGraph: () => ({ x: 0, y: 0 }),
    }) as unknown as Parameters<typeof listenToDrags>[0],
    {
      onDragStart: (_node, _at, cancel) => (isTaken ? undefined : cancel()),
      onDrag: () => undefined,
    } as Partial<DrawingEvents> as DrawingEvents,
    () => undefined,
  );
  const event = { x: 0, y: 0 };
  sigma.emit("nodeDragStart", {
    ...{ node: "0", event },
    preventSigmaDefault: vi.fn(),
  });
  // Whether the library is kept from moving the view with the pointer or the finger
  const isKept = (captor: EventEmitter, name: string) => {
    const preventSigmaDefault = vi.fn();
    captor.emit(name, { preventSigmaDefault });
    return preventSigmaDefault.mock.calls.length > 0;
  };
  return {
    ...{ next },
    left: () => left,
    moves: () => [isKept(mouse, "mousemovebody"), isKept(fingers, "touchmove")],
    lift: () => mouse.emit("mouseup"),
    liftFinger: () => fingers.emit("touchup"),
    // The browser has not told that it was lifted
    pressAgain: () => mouse.emit("mousedown"),
    touchAgain: () => fingers.emit("touchdown"),
  };
}

// The library ends a drag, and forgets that the node is hovered, when the node leaves the graph that it shows. Of
// another graph it takes no notice, and would then draw a node that is not in it
test("a graph without the dragged node comes: the node leaves the graph that is shown, before that is replaced", () => {
  const { left, next, moves } = setup();
  expect(moves()).toEqual([false, false]);
  next(graphOf("1"));
  expect(left()).toEqual(["1"]);
});

test.each(["lift", "liftFinger", "pressAgain", "touchAgain"] as const)(
  "after that the pointer moves nothing until %s",
  (up) => {
    const { next, moves, ...it } = setup();
    next(graphOf("1"));
    expect(moves()).toEqual([true, true]);
    it[up]();
    expect(moves()).toEqual([false, false]);
  },
);

test("a second finger comes while a node is dragged, and then a graph without the node: it leaves the graph that is shown", () => {
  const { left, next, moves, touchAgain } = setup();
  touchAgain();
  next(graphOf("1"));
  expect(left()).toEqual(["1"]);
  expect(moves()).toEqual([true, true]);
});

test("a graph that still has the dragged node changes nothing", () => {
  const { left, next, moves } = setup();
  next(graphOf("0", "2"));
  expect(left()).toEqual(["0", "1"]);
  expect(moves()).toEqual([false, false]);
});

test("a drag that has ended, or was not begun, changes nothing", () => {
  const ended = setup();
  ended.lift();
  const refused = setup(false);
  for (const { left, next, moves } of [ended, refused]) {
    next(graphOf("1"));
    expect(left()).toEqual(["0", "1"]);
    expect(moves()).toEqual([false, false]);
  }
});
