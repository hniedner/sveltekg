// What a finger that comes down beside a line meets, on a made picture of what lies where. With a real one:
// site/browser/chosen.spec.ts
import { expect, test } from "vitest";
import type { Drawn } from "./edge-line.ts";
import type { Place } from "./layout/place.ts";
import { giveReach, nearest } from "./reach.ts";

const WIDE = 100;
const HIGH = 80;
const KINDS: Record<number, string> = { 1: "node", 2: "edge", 3: "edge" };

/**
 * A drawing of 100 by 80 pixels, of which `thingAt` says what is drawn there; the picture is read at half the size.
 * `dots`: the middles of its nodes, by their place in the list. `ends`: those of each line, and `way` how it runs
 */
function drawing(
  thingAt: (x: number, y: number) => number,
  {
    isOn = true,
    pixelRatio = 2,
    dots = [],
    ends = [
      { x: -900, y: 0 },
      { x: 900, y: 0 },
    ],
    way = {},
  }: {
    isOn?: boolean;
    pixelRatio?: number;
    dots?: readonly Place[];
    ends?: readonly [Place, Place];
    way?: Drawn;
  } = {},
) {
  const scale = pixelRatio / 2;
  const at = (x: number, y: number) => {
    const isIn = x >= 0 && y >= 0 && x < WIDE * scale && y < HIGH * scale;
    // From below
    return isIn
      ? thingAt((x + 0.5) / scale, HIGH - (y + 0.5) / scale)
      : undefined;
  };
  const sigma = {
    getHitAtPosition({ x, y }: { x: number; y: number }) {
      const thing = at(
        Math.floor(x * scale),
        Math.floor(HIGH * scale - y * scale),
      );
      return thing ? { kind: KINDS[thing], key: String(thing) } : null;
    },
    webGLContext: {
      drawingBufferHeight: HIGH * pixelRatio,
      readPixels(
        left: number,
        low: number,
        across: number,
        up: number,
        _format: number,
        _type: number,
        into: Uint8Array<ArrayBuffer>,
      ) {
        const all = new Uint32Array(into.buffer);
        for (let i = 0; i < across * up; i += 1) {
          const thing = at(left + (i % across), low + Math.floor(i / across));
          if (thing !== undefined) all[i] = thing;
        }
      },
    },
    internals: { pixelRatio, settings: { pickingDownSizingRatio: 2 } },
    getDimensions: () => ({ width: WIDE, height: HIGH }),
    getGraph: () => ({
      extremities: () => ["from", "to"],
      getEdgeAttributes: () => way,
      getNodeAttributes: (end: string) => ends[end === "to" ? 1 : 0],
      forEachNode: (tell: (key: string, node: Place) => void) =>
        dots.forEach((dot, i) => tell(`dot ${i}`, dot)),
    }),
    graphToViewport: (place: Place) => place,
  };
  giveReach(sigma, () => isOn);
  return (x: number, y: number, original: object = { touches: [] }) => {
    const hit = sigma.getHitAtPosition({ x, y, original } as never);
    return hit?.key;
  };
}

const row =
  (from: number, to: number, thing: number) => (_: number, y: number) =>
    y >= from && y < to ? thing : 0;

test.each([1, 2, 3])(
  "with %i device pixels to one, a finger meets a line up to 12 pixels above and below it",
  (pixelRatio) => {
    const meets = drawing(row(40, 42, 2), { pixelRatio });
    expect([30, 41, 52].map((y) => meets(50, y))).toEqual(["2", "2", "2"]);
    expect([26, 56].map((y) => meets(50, y))).toEqual([undefined, undefined]);
  },
);

test.each([2.625, 2.75, 3, 3.5])(
  "with %f device pixels to one it meets a thin line from each whole pixel in reach, wherever that runs",
  (pixelRatio) => {
    const lost = Array.from({ length: 60 }, (_, i) => i + 15).flatMap((at) => {
      const across = drawing(row(at, at + 1, 2), { pixelRatio });
      const down = drawing((x) => row(at, at + 1, 2)(0, x), { pixelRatio });
      return [-9, -5, 5, 9].filter(
        (far) => !across(50, at + far) || !down(at + far, 40),
      );
    });
    expect(lost).toEqual([]);
  },
);

test("at the border of the drawing it does so too", () => {
  const meets = drawing((x) => (x < 2 ? 2 : 0));
  expect(meets(9, 1)).toBe("2");
  expect(meets(9, 79)).toBe("2");
});

test("of two lines it meets the nearer one, and one that it is on before any other", () => {
  const meets = drawing((_, y) => row(40, 42, 2)(0, y) || row(50, 52, 3)(0, y));
  expect([44, 48, 51].map((y) => meets(50, y))).toEqual(["2", "3", "3"]);
});

const MIDDLE = { x: 50, y: 41 };
const LINE = row(40, 42, 2);

test("a finger up to 22 pixels from the middle of a dot meets the dot, also where it is on one of its lines", () => {
  const meets = drawing(LINE, { dots: [MIDDLE] });
  const at = (x: number, y = 41) => meets(MIDDLE.x + x, y);
  expect([0, 21, -21].map((x) => at(x))).toEqual(["dot 0", "dot 0", "dot 0"]);
  expect([at(15, 27), at(0, 60)]).toEqual(["dot 0", "dot 0"]);
  expect([at(24), at(-24), at(22, 48)]).toEqual(["2", "2", "2"]);
  expect(at(0, 65)).toBeUndefined();
});

test("of two dots it meets the nearer one", () => {
  const meets = drawing(() => 0, { dots: [MIDDLE, { x: 60, y: 41 }] });
  expect([54, 56].map((x) => meets(x, 50))).toEqual(["dot 0", "dot 1"]);
});

test("the middle of a short line is the line's, and a finger that is nearer to a dot than to that meets the dot", () => {
  const ends = [MIDDLE, { x: 80, y: 41 }] as const;
  const meets = drawing(LINE, { dots: ends, ends });
  expect([58, 60, 65, 70, 72].map((x) => meets(x, 41))).toEqual([
    ...["dot 0", "2", "2", "2", "dot 1"],
  ]);
  expect([meets(65, 51), meets(55, 51), meets(50, 60)]).toEqual([
    ...["2", "dot 0", "dot 0"],
  ]);
});

test("a dot has 12 pixels where the line near it is its own loop", () => {
  const meets = drawing(LINE, {
    dots: [MIDDLE],
    ends: [MIDDLE, MIDDLE],
  });
  expect([61, 63].map((x) => meets(x, 41))).toEqual(["dot 0", "2"]);
});

test("a dot has its room too where nobody listens to lines, but not for the mouse", () => {
  const meets = drawing(LINE, { dots: [MIDDLE], isOn: false });
  expect(meets(50, 55)).toBe("dot 0");
  expect(meets(50, 55, {})).toBeUndefined();
  expect(drawing(LINE, { dots: [MIDDLE] })(55, 41, {})).toBe("2");
});

test("where a large node is nearer than the line it is on the ground", () => {
  const meets = drawing((x, y) => (x < 20 ? 1 : row(40, 42, 2)(0, y)));
  expect(meets(22, 48)).toBeUndefined();
  expect(meets(40, 48)).toBe("2");
});

test("the mouse has to be on the line, and so has a finger where nobody listens to lines", () => {
  const lines = row(40, 42, 2);
  expect(drawing(lines)(50, 45, {})).toBeUndefined();
  expect(drawing(lines)(50, 41, {})).toBe("2");
  expect(drawing(lines, { isOn: false })(50, 45)).toBeUndefined();
});

test("the corners of the square that is read are out of reach", () => {
  const pixels = new Uint32Array(25);
  pixels[0] = 7;
  expect(nearest(pixels, 5)).toEqual([]);
  pixels[2] = 7;
  expect(nearest(pixels, 5)).toEqual([{ x: 0, y: -2 }]);
});

test("on a line that nobody listens to, the dot has its room there too, and further away the line is met as ever", () => {
  const ends = [MIDDLE, { x: 80, y: 41 }] as const;
  const meets = drawing(LINE, { dots: ends, ends, isOn: false });
  expect([64, 66].map((x) => meets(x, 41))).toEqual(["dot 0", "dot 1"]);
  expect(meets(20, 41)).toBe("2");
});

test("the middle of a line that bends is where it is drawn, beside a dot that stands between its ends", () => {
  const bent = (x: number, y: number) => row(58, 60, 2)(x, y);
  const ends = [
    { x: 10, y: 41 },
    { x: 90, y: 41 },
  ] as const;
  const way = { path: "curved", curvature: -0.45 } as const;
  const meets = drawing(bent, { dots: [MIDDLE], ends, way });
  expect([meets(50, 59), meets(50, 62), meets(50, 50)]).toEqual([
    ...["2", "2", "dot 0"],
  ]);
});

test("the middle of a line along the ranks is where it is drawn, also near the dot of another row", () => {
  // Level up to its middle, and from there down to the other end
  const ends = [
    { x: 10, y: 10 },
    { x: 90, y: 75 },
  ] as const;
  const ranks = { along: "x", from: 0.5, to: 1, aside: 0, apart: 0 } as const;
  const meets = drawing((x, y) => (x < 52 ? row(9, 11, 2)(x, y) : 0), {
    ...{ dots: [{ x: 50, y: 25 }], ends },
    way: { path: "ranks", ranks },
  });
  expect([meets(50, 10), meets(50, 13), meets(50, 20)]).toEqual([
    ...["2", "2", "dot 0"],
  ]);
});

test("a dot that is out of view is not met from the rim, and one in view is", () => {
  const meets = drawing(() => 0, {
    dots: [
      { x: -8, y: 40 },
      { x: 20, y: 40 },
      { x: 60, y: 84 },
    ],
  });
  expect([meets(4, 40), meets(60, 78)]).toEqual(["dot 1", undefined]);
});
