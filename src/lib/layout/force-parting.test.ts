// How the force layout parts nodes that stand too near. The forces rest here, so the nodes start where they are given.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ForceRun } from "./force.ts";
import { forceStep } from "./libraries.js";
import type { Place } from "./place.ts";
import { distance, graph } from "../../../test/graphs.ts";

beforeEach(() => {
  vi.spyOn(forceStep, "run").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

// The end of a run over two nodes that stand here
function parted(a: Place, b: Place): [Place, Place] {
  const run = new ForceRun(
    graph("a b"),
    new Map([
      ["a", a],
      ["b", b],
    ]),
  );
  while (!run.done) run.step();
  const at = run.places();
  return [at.get("a")!, at.get("b")!];
}

test.each<[string, Place, Place]>([
  ["side by side", { x: 0, y: 0 }, { x: 10, y: 0 }],
  ["one over the other", { x: 5, y: 30 }, { x: 5, y: 18 }],
  ["aslant", { x: -4, y: 3 }, { x: 4, y: 9 }],
])(
  "two nodes too near %s part along the line between them, each as far as the other, and no further than need be",
  (_, a, b) => {
    const [one, other] = parted(a, b);
    // Two radii of 10 and some room
    expect(distance(one, other)).toBeGreaterThan(24);
    expect(distance(one, other)).toBeLessThan(40);
    expect((one.x + other.x) / 2).toBeCloseTo((a.x + b.x) / 2, 3);
    expect((one.y + other.y) / 2).toBeCloseTo((a.y + b.y) / 2, 3);
    const turned =
      (other.x - one.x) * (b.y - a.y) - (other.y - one.y) * (b.x - a.x);
    expect(turned).toBeCloseTo(0, 2);
    expect(Math.sign(other.x - one.x)).toBe(Math.sign(b.x - a.x));
    expect(Math.sign(other.y - one.y)).toBe(Math.sign(b.y - a.y));
  },
);

test("two nodes on one point part too", () => {
  const [one, other] = parted({ x: 7, y: 7 }, { x: 7, y: 7 });
  expect(distance(one, other)).toBeGreaterThan(24);
});

test("a run that is done stays done and moves nothing, also when a node is then put on another", () => {
  const run = new ForceRun(graph("a b c"));
  while (!run.done) run.step();
  const place = run.places().get("b")!;
  run.hold("a", place);
  const before = [...run.places()];
  run.step();
  expect(run.done).toBe(true);
  expect([...run.places()]).toEqual(before);
});
