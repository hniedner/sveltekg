// What a finger that comes down beside a line meets, on a made picture of what lies where. With a real one:
// site/browser/chosen.spec.ts
import { expect, test } from "vitest";
import type { Place } from "./layout/place.ts";
import { giveReach, nearest } from "./reach.ts";

const WIDE = 100;
const HIGH = 80;
const KINDS: Record<number, string> = { 1: "node", 2: "edge", 3: "edge" };

/**
 * A drawing of 100 by 80 pixels, of which `thingAt` says what is drawn there; the picture is read at half the size.
 * `middle`: that of its node
 */
function drawing(
  thingAt: (x: number, y: number) => number,
  {
    isOn = true,
    pixelRatio = 2,
    middle = { x: NaN, y: NaN },
  }: { isOn?: boolean; pixelRatio?: number; middle?: Place } = {},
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
    getGraph: () => ({ getNodeAttributes: () => middle }),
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

const DOT = { x: 50, y: 41 };
// Its radius is 3, and a line runs through it
const withDot = (x: number, y: number) =>
  Math.hypot(x - DOT.x, y - DOT.y) < 3 ? 1 : row(40, 42, 2)(x, y);

test("near a small dot the dot goes before its lines, also where the finger is on one of them", () => {
  const meets = drawing(withDot, { middle: DOT });
  const at = (x: number, y = 41) => meets(DOT.x + x, y);
  expect([0, 5, 11, -11].map((x) => at(x))).toEqual(["1", "1", "1", "1"]);
  expect([at(8, 33), at(0, 52)]).toEqual(["1", "1"]);
  expect([at(14), at(-14), at(10, 50)]).toEqual(["2", "2", "2"]);
});

test("the mouse meets the line beside a dot as ever", () => {
  const meets = drawing(withDot, { middle: DOT });
  expect(meets(DOT.x + 5, 41, {})).toBe("2");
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
