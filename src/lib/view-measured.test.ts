// What a measurement of the graph keeps in mind when it is measured again, the room for names that are others once it is
// drawn smaller, and how long nodes must have moved for the view to glide to the whole.
import { expect, test } from "vitest";
import {
  beside,
  endAt,
  inLine,
  ordinary,
  rows,
  SCREEN,
  SHAPED,
  staged,
  zoomOf,
  type Ends,
} from "../../test/view-stage.ts";
import { PADDING } from "./room.ts";

type Moved = ReturnType<typeof staged>["it"];

test("a graph whose layout counts in pixels is not enlarged beyond those, also once it has other styles", () => {
  const { data, places } = rows(4);
  const seen = staged(data, places);
  seen.it.measure(10, undefined, null, true);
  seen.it.fit(places);
  expect(zoomOf(seen)).toBeCloseTo(1, 6);
  seen.it.measure(12);
  seen.it.fit(places);
  expect(zoomOf(seen)).toBeCloseTo(1, 6);
});

test("how far apart a layout lets nodes be taken to stand holds once the graph has other styles", () => {
  const { data, places } = rows(20);
  const seen = staged(data, places);
  const usual = seen.it.share(1);
  seen.it.measure(10, undefined, 8);
  const taken = seen.it.share(1);
  expect(taken).toBeLessThan(usual);
  seen.it.measure(10);
  expect(seen.it.share(1)).toBeCloseTo(taken, 10);
});

test("names that only show once the graph is drawn smaller have room too, and the nodes are as small as seen then", () => {
  const { data, places } = inLine(18);
  const last = places.get("n17")!;
  const ends: Ends = (_, isAgain) => [endAt(last, isAgain ? 300 : 100)];
  const seen = staged(data, places, 10, { ends });
  expect(seen.it.spot("n17")!.x + 300).toBeLessThanOrEqual(SCREEN.width);
  const apart = seen.apart(places.get("n0")!, places.get("n1")!);
  expect(apart).toBeLessThan(50);
  expect(seen.it.share(1)).toBeCloseTo(apart / 50, 6);
});

// At 60 pictures a second
test.each([
  [5, 0],
  [40, 1],
])(
  "arrived after %d pictures of the whole, the view glides %d times to make room for the names",
  (pictures, glides) => {
    const shape = SHAPED["wider than the view"];
    const ends = beside(shape, ordinary);
    const seen = staged(shape.data, shape.places, 10, { ends });
    // The first and the last picture are of the graph as it is shown and as it has arrived
    for (let i = 2; i < pictures; i += 1) seen.move(shape.places);
    seen.arrive(shape.places);
    expect(seen.glides).toHaveLength(glides);
  },
);

// As a panel has for a moment that slides open: nothing is left inside of what the drawing keeps free at the edges
test.each([
  ["a glide to a node", (it: Moved) => it.glideTo("n3")],
  ["a jump to a node", (it: Moved) => it.jumpTo("n3")],
  ["a view of some nodes", (it: Moved) => it.fitTo(["n2", "n3"], true)],
  ["a step closer", (it: Moved) => it.zoom(1, true)],
])(
  "in a view that is only as high as its free edges %s comes no closer than where there is room",
  (_, move) => {
    const { data, places } = rows(20);
    const stateIn = (height: number) => {
      const seen = staged(data, places, 10, {
        screen: { width: 800, height },
      });
      move(seen.it);
      return seen.now();
    };
    const closest = stateIn(400).ratio;
    const { x, y, ratio } = stateIn(2 * PADDING);
    expect(ratio).toBeGreaterThanOrEqual(closest / 2);
    expect([x, y].every(Number.isFinite)).toBe(true);
  },
);
