// What a step of the force layout costs, counted and not timed.
import { expect, test, vi } from "vitest";
import { SeenForce } from "./force-seen.ts";
import { ForceRun } from "./force.ts";
import { forceStep } from "./libraries.js";
import type { Place } from "./place.ts";
import { UNSEEN } from "./seen.ts";
import { distance, graph } from "../../../test/graphs.ts";

const names = (count: number) =>
  Array.from({ length: count }, (_, i) => `n${i}`);

// How many pairs of nodes a pass against overlap compares: it takes one square root for each
function comparedIn(run: ForceRun): number {
  const roots = vi.spyOn(Math, "sqrt");
  run.step();
  const { length } = roots.mock.calls;
  roots.mockRestore();
  return length;
}

// How often a step of the forces reads the nodes
function readsIn(run: ForceRun): number {
  const step = forceStep.run.bind(forceStep);
  let reads = 0;
  const counting = vi.spyOn(forceStep, "run");
  counting.mockImplementation((settings, nodes, edges) => {
    const counted = new Proxy(nodes, {
      get(target, key) {
        reads += 1;
        return Reflect.get(target, key, target) as unknown;
      },
    });
    step(settings, counted, edges);
  });
  run.step();
  counting.mockRestore();
  return reads;
}

// Apart by `gap` in both directions, 25 in a row
const lattice = (count: number, gap: number): Map<string, Place> =>
  new Map(
    names(count).map((id, i) => [
      id,
      { x: gap * (i % 25), y: gap * Math.floor(i / 25) },
    ]),
  );

// 500 nodes that overlap a little, all forces done
function parting(): ForceRun {
  const run = new ForceRun(graph(names(500).join(" ")), lattice(500, 20));
  for (let step = 0; step < 30; step += 1) run.step();
  return run;
}

test("nodes are parted from those near them, and not each weighed against each other", () => {
  // Of 124,750 pairs some 15,000 are near by x
  expect(comparedIn(parting())).toBeLessThan(500 * 60);
});

// The library's pass compares nearly every pair of nodes when one of them stretches its grid
test.each<[string, Place]>([
  ["to the left", { x: -1e5, y: 0 }],
  ["to the right", { x: 1e5, y: 0 }],
  ["below", { x: 0, y: -1e5 }],
  ["above", { x: 0, y: 1e5 }],
])(
  "a node held far out %s does not make the parting of the others more work",
  (_, place) => {
    const [free, held] = [parting(), parting()];
    held.hold("n5", place);
    const usual = comparedIn(free);
    expect(usual).toBeGreaterThan(500);
    expect(comparedIn(held)).toBeLessThan(1.5 * usual);
    expect(held.done).toBe(false);
  },
);

const SIDES: [string, "x" | "y", 1 | -1][] = [
  ["to the left", "x", -1],
  ["to the right", "x", 1],
  ["below", "y", -1],
  ["above", "y", 1],
];

test.each(SIDES)(
  "a node dropped just outside of the others, %s, has room at the end",
  (_, axis, sign) => {
    // Nine with room to give way
    const places = names(9).map((id, i): [string, Place] => [
      id,
      { x: 100 * (i % 3), y: 100 * Math.floor(i / 3) },
    ]);
    const run = new ForceRun(graph(names(9).join(" ")), new Map(places));
    for (let step = 0; step < 30; step += 1) run.step();
    const others = () =>
      [...run.places()].filter(([id]) => id !== "n4").map(([, at]) => at);
    const outermost = others().reduce((best, each) =>
      sign * (each[axis] - best[axis]) > 0 ? each : best,
    );
    // Nearer to it than two nodes may be
    const place = { ...outermost, [axis]: outermost[axis] + sign * 20 };
    run.hold("n4", place);
    while (!run.done) run.step();
    expect(
      Math.min(...others().map((other) => distance(other, place))),
    ).toBeGreaterThan(27);
  },
);

test("in a large graph a step of the forces does not weigh each node against each other", () => {
  const step = (count: number) =>
    readsIn(new ForceRun(graph(names(count).join(" "))));
  // Five times as many nodes are 25 times as many pairs
  expect(step(2000) / step(400)).toBeLessThan(12);
});

test("a few nodes that are all joined to each other are laid out soon, however many edges that makes", () => {
  const nodes = Array.from({ length: 79 }, (_, i) => ({
    id: `n${i}`,
    label: `Node ${i}`,
  }));
  const edges = nodes.flatMap(({ id: source }, i) =>
    nodes.slice(i + 1).map(({ id: target }) => ({ source, target })),
  );
  const run = new SeenForce({ nodes, edges }, UNSEEN);
  // It takes a small part of this, and minutes where each place that is tried is held against each edge
  const until = performance.now() + 5_000;
  while (!run.done && performance.now() < until) run.step();
  expect(run.done).toBe(true);
}, 30_000);
