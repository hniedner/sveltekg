// The room that a pill takes and what writing one costs, at the writer, on a canvas that records
// (test/label-stage.ts). Its colours are for the browser specs (site/browser/pills.spec.ts).
import { expect, test, vi } from "vitest";
import { NEAR, stage, withFonts, type Ink } from "../../test/label-stage.ts";
import type { GraphData } from "./data.ts";

withFonts();

// How far the ground under each name reaches beside its letters, left and right
function reach(drawn: readonly Ink[]) {
  const grounds = drawn.filter(({ does }) => does === "plate");
  return drawn
    .filter(({ does }) => does === "fill")
    .map((name) => {
      const under = grounds.find(
        (it) =>
          it.x <= name.x &&
          it.x + it.width >= name.x + name.width &&
          Math.abs(it.y + it.height / 2 - name.y) < it.height / 2,
      )!;
      return [name.x - under.x, under.x + under.width - (name.x + name.width)];
    });
}

test.each(["at rest", "selected"])(
  "a pill reaches 3 px beyond its letters at each side, %s",
  (state) => {
    const it = stage();
    it.zoomTo(NEAR);
    it.way("pills");
    if (state === "selected") it.mark("a", "selected");
    const all = reach(it.look());
    expect(all).toHaveLength(4);
    for (const [left, right] of all) {
      expect(left).toBeCloseTo(3, 8);
      expect(right).toBeCloseTo(3, 8);
    }
  },
);

test("the ground of a plain name that is singled out reaches no further than before", () => {
  const it = stage();
  it.zoomTo(NEAR);
  it.mark("a", "selected");
  const [ground] = it.look().filter(({ does }) => does === "plate");
  const name = it.drawn().find(({ text }) => text === "Label a")!;
  expect(name.x - ground.x).toBeCloseTo(3, 8);
});

// What one drawing of so many names with pills, each on a node of another colour, asks of the styles and of canvases
function costOf(count: number) {
  let asked = 0;
  let read = 0;
  const computed = window.getComputedStyle.bind(window);
  const styles = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((...of: Parameters<typeof getComputedStyle>) => {
      asked += 1;
      const style = computed(...of);
      return new Proxy(style, {
        get(target, name) {
          read += 1;
          const value = Reflect.get(target, name) as
            string | ((...of: unknown[]) => unknown);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    });
  const nodes = Array.from({ length: count }, (_, i) => ({
    id: `n${i}`,
    label: `Label ${i}`,
  }));
  // Ten in a row, with room for each name
  const data: GraphData = { nodes, edges: [] };
  const places = new Map(
    nodes.map(({ id }, i) => [
      id,
      { x: 150 * (i % 10), y: 580 - 30 * Math.floor(i / 10) },
    ]),
  );
  const it = stage(data, places);
  it.resize(1600, 30 * (count / 10) + 40);
  nodes.forEach(({ id }, i) =>
    it.move(id, {
      ...places.get(id)!,
      ...{ color: `#${(i + 256).toString(16).padStart(6, "0")}` },
    }),
  );
  it.way("pills");
  const canvases = vi.spyOn(document, "createElement");
  const before = { asked, read };
  const names = it.it.forPicture(() => it.texts());
  const cost = {
    names: names.length,
    asked: asked - before.asked,
    read: read - before.read,
    canvases: canvases.mock.calls.filter(([tag]) => tag === "canvas").length,
  };
  canvases.mockRestore();
  styles.mockRestore();
  document.body.replaceChildren();
  return cost;
}

test("with thousands of names, a drawing with pills asks for no computed style or canvas more than with a few, and reads three values of the styles a name at most", () => {
  const [few, many] = [costOf(100), costOf(2000)];
  expect([few.names, many.names]).toEqual([100, 2000]);
  expect(many.asked).toBeLessThanOrEqual(few.asked);
  expect(many.canvases).toBeLessThanOrEqual(few.canvases);
  expect((many.read - few.read) / 1900).toBeLessThanOrEqual(3);
});
