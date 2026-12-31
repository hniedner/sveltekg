// Boxes and the graph's own buttons, which lie over the drawing: where the whole graph is seen no box is under them. With
// a real drawing: site/browser/node-boxes.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import {
  realGraph,
  VIEW,
  type At,
  type Real,
} from "../../test/real-drawing.ts";
import { styleWith } from "../../test/rules-stage.ts";
import { fetched } from "./layout/loaded.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// At the top right of the view, as the stylesheet has them
const BUTTONS = { width: 120, height: 36, top: 8, right: 8 };
// A name of 8 letters, of 7 pixels each, in padding of 14; and a line in padding of 9
const WIDE = 8 * 7 + 2 * 14;

function lay({ width }: { width: number }, wide = BUTTONS.width): void {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const isButtons = this.matches(".skg-controls");
      const x = isButtons ? width - BUTTONS.right - wide : 0;
      const y = isButtons ? BUTTONS.top : 0;
      const size = isButtons
        ? { ...BUTTONS, width: wide }
        : { width: 0, height: 0 };
      return new DOMRect(x, y, size.width, size.height);
    },
  );
}

const graphStyle = styleWith({
  nodeTypes: { box: { box: {} }, dot: { size: 6 } },
});

/** Those whose names begin with "dot" are dots with that name, the others boxes */
const nodesOf = (at: At) =>
  Object.keys(at).map((id) => {
    const isDot = id.startsWith("dot");
    return {
      ...{ id, label: isDot ? id : "Category" },
      type: isDot ? "dot" : "box",
    };
  });

async function boxes(at: At, view = VIEW, wide?: number) {
  // There from the first picture on
  await fetched("boxes");
  lay(view, wide);
  return realGraph(at, { nodes: nodesOf(at), graphStyle }, { view });
}

/** By how many pixels a box is clear of the buttons, below them or beside them; less than none where it is under them */
function clear(it: Real, id: string, view = VIEW): number {
  const node = it.sigma.graph.getNodeAttributes(
    it.sigma.graph.findNode((_, drawn) => drawn.node.id === id)!,
  );
  const { x, y } = it.sigma.graphToViewport(node);
  const zoom = scale(it);
  const [half, high] = [(node.box!.w * zoom) / 2, (node.box!.h * zoom) / 2];
  return Math.max(
    y - high - BUTTONS.top - BUTTONS.height,
    view.width - BUTTONS.right - BUTTONS.width - (x + half),
  );
}

/** Pixels to a unit */
function scale(it: Real): number {
  const [from, to] = [0, 1].map((x) => it.sigma.graphToViewport({ x, y: 0 }));
  return to.x - from.x;
}

test("a box that would lie under the buttons stands below them", async () => {
  const it = await boxes({ a: { x: -350, y: -200 }, b: { x: 390, y: 240 } });
  expect(clear(it, "b")).toBeGreaterThan(0);
  expect(scale(it)).toBeGreaterThan(0.9);
});

test("in a view that is hardly higher than a row of boxes the graph is seen at 1:1 all the same", async () => {
  const view = { width: 600, height: 100 };
  const it = await boxes(
    { a: { x: -200, y: 0 }, b: { x: 0, y: 0 }, c: { x: 200, y: 0 } },
    view,
  );
  expect(scale(it)).toBeCloseTo(1, 2);
});

test("the names of dots at the other side do not push a box under them", async () => {
  // Beside the buttons as long as the graph is in the middle of the view
  const right = VIEW.width / 2 - BUTTONS.right - BUTTONS.width - 4;
  const name = `dot ${"with a long name ".repeat(2)}`;
  const it = await boxes({
    [name]: { x: 6 - right, y: 0 },
    b: { x: right - WIDE / 2, y: 250 },
    c: { x: 0, y: -250 },
    // By which the name has room at the left of its dot alone
    ...Object.fromEntries(
      [-1, 0, 1].map((i) => [`d${i}`, { x: 66 - right, y: 44 * i }]),
    ),
  });
  expect(clear(it, "b")).toBeGreaterThanOrEqual(0);
});

/** How many pixels the middle of the view is off the middle of the boxes, up or down */
function offMiddle(it: Real): number {
  const reach = it.sigma.graph.mapNodes((_, { y, box }) => [
    y - box!.h / 2,
    y + box!.h / 2,
  ]);
  const middle = (all: readonly number[]) =>
    (Math.min(...all) + Math.max(...all)) / 2;
  return Math.abs(middle(reach.flat()) - middle(it.sigma.box!.y)) * scale(it);
}

test("while nodes are on their way the view does not give way to the buttons, and then it glides", async () => {
  const ids = Array.from({ length: 40 }, (_, i) => `n${i}`);
  const at = (some: string[]) =>
    Object.fromEntries(some.map((id) => [id, { x: 0, y: 0 }]));
  const edges = ids.slice(1).map((target, i) => ({ source: ids[i], target }));
  const it = await boxes(at(ids.slice(0, 2)), VIEW, 900);
  await it.data(at(ids), { nodes: nodesOf(at(ids)), edges, layout: "force" });
  const off: number[] = [];
  while (it.waiting() > 0 && off.length < 5000) {
    it.frame(1000, true);
    if (it.waiting() > 0) off.push(offMiddle(it));
  }
  expect(off.length).toBeGreaterThan(20);
  expect(Math.max(...off)).toBeLessThan(1);
  // The buttons are over the graph now: it is seen lower, or smaller
  expect(offMiddle(it)).toBeGreaterThan(1);
  expect(it.glides()).toBeGreaterThan(0);
});
