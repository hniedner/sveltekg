// How large the whole view shows a small graph: in the package's own layouts a unit is a pixel, an application's own
// layout answers in any unit.
import { expect, test, vi } from "vitest";
import { graph } from "../../test/graphs.ts";
import { margins, staged, zoomOf } from "../../test/view-stage.ts";
import { layOut } from "./layout/layout.ts";
import { Positions } from "./layout/positions.ts";
import { NO_WISH, present } from "./present.ts";
import { resolveStyles } from "./style.ts";
import type { GraphLayout, LayoutFunction } from "./types.ts";

const seven = graph("a b c d e f g", "b>a c>a d>a e>a f>b g>b");
const BUILT_IN = [
  "hierarchy",
  "radial",
  "force",
  "concentric",
  "grid",
] as const;

const shownIn = (layout: GraphLayout) => {
  const places = layOut(seven, layout, {});
  const seen = staged(seven, places);
  seen.it.measure(10, undefined, null, true);
  seen.it.fit(places);
  return { seen, places };
};

test.each(BUILT_IN)(
  "%s: seven nodes are shown whole no larger than their layout means them, in the middle of the view",
  (layout) => {
    const { seen } = shownIn(layout);
    expect(zoomOf(seen)).toBeLessThanOrEqual(1 + 1e-9);
    const { left, right, top, bottom } = margins(seen);
    expect(left).toBeCloseTo(right, 3);
    expect(top).toBeCloseTo(bottom, 3);
  },
);

test("such a graph can be enlarged by hand, and the whole view brings it back", () => {
  const { seen, places } = shownIn("radial");
  const before = [...seen.it.spots()];
  seen.it.zoom(4, true);
  expect(zoomOf(seen)).toBeCloseTo(1.5 ** 4, 6);
  seen.it.fit(places);
  expect([...seen.it.spots()]).toEqual(before);
});

test("a graph whose names take room beside it glides there from where it was whole without them", () => {
  const { seen, places } = shownIn("radial");
  const before = seen.it.spots();
  seen.arrive(places);
  expect(seen.it.spots().get("a")!.x).toBeCloseTo(before.get("a")!.x, 3);
});

const ownPlaces = new Map(
  seven.nodes.map(({ id }, i) => [id, { x: i / 6, y: (i % 2) / 2 }]),
);

test("places of an application's own layout between 0 and 1 fill the view", () => {
  const seen = staged(seven, ownPlaces);
  seen.it.measure(10, undefined, null, false);
  seen.it.fit(ownPlaces);
  // As much free at both sides as the drawing library leaves in a view of this shape
  expect(margins(seen).left).toBeCloseTo(50, 3);
  expect(margins(seen).right).toBeCloseTo(50, 3);
});

// What the drawing is told each time it shows the graph
function told(positions: Positions, layout: GraphLayout | LayoutFunction) {
  const show = vi.fn();
  const none = () => undefined;
  const drawing = {
    ...{ show, restyle: none, fit: none, place: none, stay: none },
    ...{ fitTo: none, jumpTo: none, glideTo: none, zoom: none },
  };
  present(
    drawing,
    positions,
    undefined,
    {
      ...{ data: seven, visible: seven, layout, layoutOptions: {} },
      styles: resolveStyles(seven, {}),
    },
    { ...NO_WISH, still: true },
  );
  return (show.mock.lastCall![3] as { inPixels: boolean }).inPixels;
}

test("the drawing is told of places in pixels for the package's own layouts, and for no other, awaited or there", () => {
  for (const layout of BUILT_IN)
    expect(told(new Positions(), layout)).toBe(true);
  expect(told(new Positions(), () => ownPlaces)).toBe(false);
  const never = () => new Promise<typeof ownPlaces>(() => undefined);
  expect(told(new Positions(), never)).toBe(false);
});

test("where the application's own layout has failed the drawing is told of the places in pixels that take over", () => {
  const failing = () => {
    throw new Error("no layout");
  };
  expect(told(new Positions(), failing)).toBe(true);
});
