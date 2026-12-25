import { expect, test } from "vitest";
import { tipOf } from "./edge-line.ts";
import { pathOne } from "./path-one.ts";

// Windows compiles the place on the line some ten times over, and each branch in it makes that much longer: with two
// paths that had some, the first picture came after 6 seconds (docs/decisions/002-graph-stack.md)
test("the place on a line is worked out without a branch", () => {
  const { glsl } = pathOne();
  const code = glsl.replace(/\/\/.*$/gm, "");
  expect(code.match(/\b(if|for|while|switch|do)\b/g)).toBeNull();
  // One that returns early branches as well
  const functions = code.split(/^\}$/m).filter((each) => each.includes("{"));
  expect(functions.length).toBeGreaterThan(1);
  for (const each of functions)
    expect(each.match(/\breturn\b/g)).toHaveLength(1);
});

type Spot = readonly [number, number];
const NUMBER = "(-?[\\d.]+|NaN)";

// The loop of a node at 0, 0 with its tip one away, by the numbers that stand in the shader
function loop() {
  const vec2 = `vec2\\(${NUMBER}, ${NUMBER}\\)`;
  const [, ...bends] = new RegExp(`u \\* ${vec2} \\+ t \\* ${vec2}`)
    .exec(pathOne().glsl)!
    .map(Number);
  const at = (t: number): Spot => {
    const u = 1 - t;
    const on = (i: number) => 3 * t * u * (u * bends[i] + t * bends[i + 2]);
    return [on(0), on(1)];
  };
  return Array.from({ length: 1001 }, (_, i) => at(i / 1000));
}

// Up and to the right in the graph, whose y grows upwards, is up and to the right on the screen
test("the tip of a loop, halfway round, is where its label and its presses are reckoned", () => {
  const [x, y] = loop()[500];
  const tip = tipOf({ x: 0, y: 0 }, 1);
  expect(x).toBeCloseTo(tip.x, 6);
  expect(y).toBeCloseTo(-tip.y, 6);
});

test("a loop is open: its two sides stand well apart, and all of it is up and to the right of its node", () => {
  const points = loop().slice(1, -1);
  for (const [x, y] of points) expect(Math.min(x, y)).toBeGreaterThan(0);
  const aside = points.map(([x, y]) => (y - x) / Math.SQRT2);
  expect(Math.max(...aside) - Math.min(...aside)).toBeGreaterThan(0.4);
});

// By which the library places its arrow head
test("a loop is told to be as long as it is drawn", () => {
  const points = loop();
  const long = points
    .slice(1)
    .reduce(
      (sum, [x, y], i) => sum + Math.hypot(x - points[i][0], y - points[i][1]),
      0,
    );
  const told = new RegExp(`one_loop\\(\\) \\* ${NUMBER}`).exec(pathOne().glsl)!;
  expect(Math.abs(Number(told[1]) / long - 1)).toBeLessThan(0.005);
});

// The library has the vertices at even steps of t: a corner that is taken in less than one of them may be cut off
test("each step of a corner of a line that goes round is long enough for a vertex, and both corners fit", () => {
  const { glsl, segments } = pathOne();
  const step = Number(/ONE_STEP = ([\d.]+);/.exec(glsl)![1]);
  expect(step).toBeGreaterThanOrEqual(1 / segments);
  // Three of them at each corner, and half of the way at most for what comes after
  expect(6 * step).toBeLessThan(0.5);
});
