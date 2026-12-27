// When a view still shows the graph, to the pixel: a view of 1000 by 600 at one pixel to a unit, with the middle of the
// graph in its middle. Nodes have a radius of 10.
import { expect, test } from "vitest";
import { isLost, keeper } from "./keep.ts";
import { boxOf, type Place, type Places } from "./layout/place.ts";
import type { End } from "./room.ts";
import { withSides, zoomOf } from "./room.ts";

const VIEW = { width: 1000, height: 600 };
const AROUND: Places = new Map([
  ["a", { x: -400, y: -200 }],
  ["b", { x: 400, y: 200 }],
]);
const AT = { middle: { x: 0, y: 0 }, zoom: 1 };
// With room for the names around the graph, where it is shown whole for them
const ROOMY = { x: [-400, 400], y: [-400, 400] };

function sighted(
  nodes: readonly Place[],
  names: readonly End[] = [],
  whole = ROOMY,
) {
  const sigma = {
    getDimensions: () => VIEW,
    getGraph: () => ({
      mapNodes: (to: (key: string, node: object) => unknown) =>
        nodes.map((node) => to("", { ...node, size: 10 })),
    }),
  };
  const measured = {
    share: () => 1,
    ends: () => names,
    asWhole: (_: Places, ask: (box: object) => boolean) => ask(whole),
  };
  return [sigma as never, measured as never] as const;
}

test.each([
  ["right", { x: 490, y: 0 }, false],
  ["right", { x: 491, y: 0 }, true],
  ["left", { x: -490, y: 0 }, false],
  ["left", { x: -491, y: 0 }, true],
  ["upper", { x: 0, y: 290 }, false],
  ["upper", { x: 0, y: 291 }, true],
  ["lower", { x: 0, y: -290 }, false],
  ["lower", { x: 0, y: -291 }, true],
])("at the %s edge a node at %o is out of sight: %s", (_, node, isOut) => {
  expect(isLost(...sighted([node]), AROUND, AT)).toBe(isOut);
});

// A name of a node near an edge, which reaches so far beyond its node, in pixels
const named = (x: number, y: number, reach: Partial<End>): End => ({
  ...{ x, y, from: 0, left: 0, right: 0, up: 0, down: 0 },
  ...reach,
});

test.each([
  ["right", named(400, 0, { right: 100 }), false],
  ["right", named(400, 0, { right: 101 }), true],
  ["left", named(-400, 0, { left: 100 }), false],
  ["left", named(-400, 0, { left: 101 }), true],
  ["upper", named(0, 200, { up: 100 }), false],
  ["upper", named(0, 200, { up: 101 }), true],
  ["lower", named(0, -200, { down: 100 }), false],
  ["lower", named(0, -200, { down: 101 }), true],
])("at the %s edge the name %o is out of sight: %s", (_, name, isOut) => {
  expect(isLost(...sighted([], [name]), AROUND, AT)).toBe(isOut);
});

test.each([
  ["from this zoom on", 1, true],
  ["only closer", 1.1, false],
])(
  "a name beyond the edge that shows %s counts as out of sight: %s",
  (_, from, isOut) => {
    const name = named(0, 200, { up: 101, from });
    expect(isLost(...sighted([], [name]), AROUND, AT)).toBe(isOut);
  },
);

test.each([
  ["half", 1, false],
  ["less than half", 0.999, true],
])(
  "a graph that is seen at %s the length it would have whole counts as small: %s",
  (_, part, isSmall) => {
    // Its names take no room here
    const box = withSides(boxOf(AROUND));
    const look = { ...AT, zoom: (zoomOf(box, VIEW) / 2) * part };
    expect(isLost(...sighted([], [], box), AROUND, look)).toBe(isSmall);
  },
);

// What is free around a graph that is shown whole is 30 pixels at each side
test.each([
  [1000, 61, true],
  [61, 600, true],
  [1000, 60, false],
  [60, 600, false],
])(
  "a view of %d by %d that has not arrived is shown whole again: %s",
  (width, height, isDue) => {
    const sigma = { getDimensions: () => ({ width, height }) };
    const due = keeper(sigma as never, {} as never, () => null as never);
    expect(due(AROUND, true)).toBe(isDue);
  },
);
