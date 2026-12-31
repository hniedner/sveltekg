// Whether a node is in view is asked while the view still glides: it goes by where that ends.
import { expect, test } from "vitest";
import { graph } from "../../test/graphs.ts";
import type { DrawnBox } from "./box/drawn.ts";
import { Keys, toGraph } from "./graph.ts";
import { panner } from "./pan.ts";
import { resolveStyles } from "./style.ts";

// One unit is a pixel, and the camera is at the middle of a view of 400 by 300
function gliding(
  to: { x: number; ratio: number },
  moves: { x: number }[] = [],
  share = 1,
) {
  const data = graph("near far");
  const keys = new Keys();
  const places = new Map([
    ["near", { x: 0, y: 0 }],
    ["far", { x: 1000, y: 0 }],
  ]);
  const drawn = toGraph(data, resolveStyles(data, {}), places, keys);
  const [now, end] = [{ x: 0, ratio: 1 }, to].map((state) => ({
    ...{ ...state, y: 0, angle: 0 },
  }));
  const sigma = {
    getGraph: () => drawn,
    getDimensions: () => ({ width: 400, height: 300 }),
    graphToFramedGraph: (place: object) => place,
    viewportToFramedGraph: ({ x, y }: { x: number; y: number }) => ({ x, y }),
    framedGraphToViewport: (
      { x, y }: { x: number; y: number },
      { cameraState = now } = {},
    ) => ({
      x: 200 + (x - cameraState.x) / cameraState.ratio,
      y: 150 - y / cameraState.ratio,
    }),
  };
  const mover = {
    aim: () => end,
    state: () => end,
    jump: (state: { x: number }) => void moves.push(state),
  };
  const it = panner(
    sigma as unknown as Parameters<typeof panner>[0],
    keys,
    mover as unknown as Parameters<typeof panner>[2],
    () => share,
    () => undefined,
  );
  return { it, drawn };
}

test.each([
  [
    "to a node that is not in the picture yet",
    { x: 1000, ratio: 1 },
    false,
    true,
  ],
  ["away from the one that is still in it", { x: 500, ratio: 1 }, false, false],
  ["so far away that both are in it", { x: 500, ratio: 4 }, true, true],
])("while the view glides %s, what is seen is what will be", (...asked) => {
  const [, to, near, far] = asked;
  const { it } = gliding(to);
  expect([it.isSeen("near"), it.isSeen("far")]).toEqual([near, far]);
});

test("a node that is not drawn is not seen", () => {
  expect(gliding({ x: 0, ratio: 1 }).it.isSeen("gone")).toBe(false);
});

test("a box that leaves less room beside it than a dot has is still brought into view whole", () => {
  const moves: { x: number }[] = [];
  const { it, drawn } = gliding({ x: 850, ratio: 1 }, moves);
  const box = { w: 380, h: 40 } as DrawnBox;
  drawn.setNodeAttribute(drawn.nodes()[1], "box", box);
  it.reveal("far", true);
  // From the middle of the view, which is 400 wide
  const off = 1000 - moves[0].x;
  expect(Math.abs(off)).toBeLessThanOrEqual(10);
});

// Where the far node is on the screen, how large its box is as written, and at what share of that it is drawn
test.each([
  ["is inside at the size it is drawn in", 100, 60, 120, 60, 0.5],
  ["is wider than the view", 100, 150, 500, 60, 1],
])("a node whose box %s is left where it is", (_, x, y, w, h, share) => {
  const moves: { x: number }[] = [];
  const { it, drawn } = gliding({ x: 0, ratio: 1 }, moves, share);
  const [, far] = drawn.nodes();
  const box = { w, h } as DrawnBox;
  drawn.mergeNodeAttributes(far, { box, x: x - 200, y: 150 - y });
  it.reveal("far", true);
  expect(moves).toEqual([]);
});
