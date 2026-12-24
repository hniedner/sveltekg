// The force layout computed in steps, and the frames that drive it. No drawing, no browser: the clock is handed in.
import { UndirectedGraph } from "graphology";
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { SeenForce } from "./force-seen.ts";
import { ForceRun } from "./force.ts";
import { UNSEEN } from "./seen.ts";
import { layOut } from "./layout.ts";
import { forceAtlas2 } from "./libraries.js";
import { onCircle, type Place } from "./place.ts";
import { FRAMES, glide, settle } from "./settle.ts";
import { frames, runFrames } from "../../../test/frames.ts";
import { distance, graph } from "../../../test/graphs.ts";

// A tree of 60 nodes
const ids = Array.from({ length: 60 }, (_, i) => `n${i}`);
const tree = graph(
  ids.join(" "),
  ids
    .slice(1)
    .map((id, i) => `${id}>n${Math.floor(i / 3)}`)
    .join(" "),
);

// What the library's own whole run gives, with the start, sizes and settings of the force layout
function byTheLibrary({ nodes, edges }: GraphData): [string, Place][] {
  const own = new UndirectedGraph<{ x: number; y: number; size: number }>();
  const keys = new Map(nodes.map(({ id }, index) => [id, String(index)]));
  onCircle({ x: 0, y: 0 }, 10 * Math.sqrt(nodes.length), nodes.length).forEach(
    (place, index) => own.addNode(String(index), { ...place, size: 10 }),
  );
  for (const { source, target } of edges)
    own.mergeEdge(keys.get(source), keys.get(target));
  forceAtlas2.assign(own, {
    iterations: 250,
    settings: {
      ...forceAtlas2.inferSettings(own),
      barnesHutOptimize: false,
      adjustSizes: false,
    },
  });
  return nodes.map(({ id }, index) => {
    const { x, y } = own.getNodeAttributes(String(index));
    return [id, { x, y }];
  });
}

// Steps to the end, and says how many it took; `after` is called after each
function toEnd(run: ForceRun, after: (steps: number) => void = () => {}) {
  let steps = 0;
  while (!run.done) {
    if (steps === 1000) throw new Error("the run does not end");
    run.step();
    after((steps += 1));
  }
  return steps;
}

test("the forces in single steps end where the library's own whole run does", () => {
  const run = new ForceRun(tree);
  for (let step = 0; step < 250; step += 1) run.step();
  expect(run.done).toBe(false);
  expect([...run.places()]).toEqual(byTheLibrary(tree));
});

test("a run that is done does nothing further", () => {
  const run = new ForceRun(tree);
  toEnd(run);
  const places = [...run.places()];
  run.step();
  expect(run.done).toBe(true);
  expect([...run.places()]).toEqual(places);
});

const nearest = (places: Place[]) =>
  Math.min(
    ...places.flatMap((a, i) => places.slice(0, i).map((b) => distance(a, b))),
  );

test.each([60, 99, 300])(
  "of %i nodes round one no two are left on each other",
  (count) => {
    const star = Array.from({ length: count }, (_, i) => `n${i}`);
    const run = new ForceRun(
      graph(
        ["middle", ...star].join(" "),
        star.map((id) => `${id}>middle`).join(" "),
      ),
    );
    toEnd(run);
    // Two nodes of size 10 and some room
    expect(nearest([...run.places().values()])).toBeGreaterThan(24);
  },
);

test("a run over no nodes is done at once", () => {
  const run = new ForceRun({ nodes: [], edges: [] });
  expect(run.done).toBe(true);
  expect(run.places().size).toBe(0);
});

// Well outside where the tree lies
const HELD = { x: 1234.567, y: -987.6 };
// n5's parent and children
const NEAR_N5 = ["n1", "n16", "n17", "n18"];

// Nodes that share their place with an earlier one
const onTop = (places: Place[]) =>
  places.filter((a, i) =>
    places.slice(0, i).some((b) => distance(a, b) < 1e-6),
  );

// How far n5's neighbours are from the held place, in all
const fromHeld = (run: ForceRun) =>
  NEAR_N5.reduce((sum, id) => sum + distance(run.places().get(id)!, HELD), 0);

test.each([
  ["before the first step", 0],
  ["while the forces act", 100],
  ["while overlaps are parted", 250],
])("a node held %s is exactly there from then on", (_when, at) => {
  const run = new ForceRun(tree);
  for (let step = 0; step < at; step += 1) run.step();
  run.hold("n5", HELD);
  expect(run.places().get("n5")).toEqual(HELD);
  const elsewhere: number[] = [];
  toEnd(run, (step) => {
    const { x, y } = run.places().get("n5")!;
    if (x !== HELD.x || y !== HELD.y) elsewhere.push(step);
  });
  expect(elsewhere).toEqual([]);
  expect(run.places().get("n5")).toEqual(HELD);
  expect(onTop([...run.places().values()])).toEqual([]);
});

test.each([
  ["before the first step", 0],
  ["while the forces act", 100],
])(
  "around a node held %s the rest settles: its neighbours come towards it",
  (_when, at) => {
    const free = new ForceRun(tree);
    toEnd(free);
    const run = new ForceRun(tree);
    for (let step = 0; step < at; step += 1) run.step();
    run.hold("n5", HELD);
    toEnd(run);
    expect(fromHeld(run)).toBeLessThan(fromHeld(free) / 2);
  },
);

test.each([
  ["an earlier", "n5", "n40"],
  ["a later", "n40", "n5"],
])(
  "a node dropped on %s one after the forces have acted has room at the end",
  (_which, dropped, on) => {
    const run = new ForceRun(tree);
    for (let step = 0; step < 252; step += 1) run.step();
    const { x, y } = run.places().get(on)!;
    const place = { x: x + 3, y: y + 3 };
    run.hold(dropped, place);
    toEnd(run);
    const places = run.places();
    expect(places.get(dropped)).toEqual(place);
    const others = ids.filter((id) => id !== dropped);
    // Two nodes of size 10 and their margins of 4
    expect(
      Math.min(...others.map((id) => distance(places.get(id)!, place))),
    ).toBeGreaterThan(27);
  },
);

test("a large graph is laid out in fewer steps, also where two of its nodes never part", () => {
  const bare = (count: number) =>
    graph(Array.from({ length: count }, (_, i) => `n${i}`).join(" "));
  expect(1.4 * toEnd(new ForceRun(bare(2100)))).toBeLessThan(
    toEnd(new ForceRun(bare(100))),
  );
  // From places that are there already, with two nodes held on one
  const again = (count: number) => {
    const data = bare(count);
    const at = new Map(
      data.nodes.map(({ id }, i): [string, Place] => [
        id,
        { x: 40 * (i % 25), y: 40 * Math.floor(i / 25) },
      ]),
    );
    const run = new ForceRun(data, at);
    for (const id of ["n0", "n1"]) run.hold(id, at.get("n0")!);
    return run;
  };
  // Those two alone would never let it end before its time
  expect(toEnd(again(1000))).toBeLessThan(100);
}, 60_000);

// A run of `length` steps, each of which takes `cost` ms
function timed(length: number, cost: number) {
  let time = 1000;
  let steps = 0;
  const clock = frames();
  const run = {
    get done() {
      return steps === length;
    },
    step() {
      steps += 1;
      time += cost;
    },
  };
  return {
    run,
    steps: () => steps,
    queue: clock,
    clock: { now: () => time, frame: clock.frame },
  };
}

test.each([
  ["3 ms", 3, [3, 6, 9, 10]],
  ["1 ms", 1, [8, 10]],
  ["more than the budget", 40, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
])(
  "with steps of %s each frame takes what fits into 8 ms, at least one",
  (_name, cost, after) => {
    const { run, steps, queue, clock } = timed(10, cost);
    const seen: [number, boolean][] = [];
    settle(run, clock, (done) => seen.push([steps(), done]));
    // Nothing outside a frame
    expect(steps()).toBe(0);
    runFrames(queue);
    expect(seen).toEqual(after.map((count) => [count, count === 10]));
  },
);

test("a frame takes one step when the clock is past the budget before it", () => {
  const { run, steps, queue } = timed(3, 0);
  let time = 0;
  const seen: number[] = [];
  settle(run, { now: () => (time += 100), frame: queue.frame }, () =>
    seen.push(steps()),
  );
  runFrames(queue);
  expect(seen).toEqual([1, 2, 3]);
});

test.each([
  ["before the first frame", 0],
  ["between frames", 2],
])("stopped %s, there is no further step and no onframe", (_when, before) => {
  const { run, steps, queue, clock } = timed(100, 40);
  let calls = 0;
  const stop = settle(run, clock, () => (calls += 1));
  for (let frame = 0; frame < before; frame += 1) queue.run();
  stop();
  runFrames(queue);
  expect([steps(), calls]).toEqual([before, before]);
});

test("stopped from onframe, there is no further step and no onframe", () => {
  const { run, steps, queue, clock } = timed(100, 40);
  let calls = 0;
  const stop: () => void = settle(run, clock, () => {
    calls += 1;
    stop();
  });
  runFrames(queue);
  expect([steps(), calls]).toEqual([1, 1]);
});

test.each([
  ["stands still", () => 0],
  ["runs slowly", (calls: number) => calls * 20],
  ["jumps", (calls: number) => (calls % 7 === 0 ? calls * 1000 : calls)],
])("with a clock that %s the run ends where the layout does", (_name, time) => {
  const run = new SeenForce(tree, UNSEEN);
  const queue = frames();
  let calls = 0;
  const last: boolean[] = [];
  settle(run, { now: () => time((calls += 1)), frame: queue.frame }, (done) =>
    last.push(done),
  );
  runFrames(queue);
  expect(last.at(-1)).toBe(true);
  expect([...run.places()]).toEqual([...layOut(tree, "force", {})]);
});

test("the browser's frames drive a run to its end, and a frame can be taken back", async () => {
  const { run, steps } = timed(3, 0);
  const called: string[] = [];
  FRAMES.frame(() => called.push("taken back"))();
  await new Promise<void>((end) =>
    settle(run, { ...FRAMES, now: () => called.length * 8 }, (done) => {
      called.push("frame");
      if (done) end();
    }),
  );
  expect(steps()).toBe(3);
  expect(called).toContain("frame");
  expect(called).not.toContain("taken back");
  expect(FRAMES.now()).toBeLessThanOrEqual(performance.now());
});

test("a glide tells the share of half a second that has gone by, up to the whole, and then ends", () => {
  let time = 1000;
  const queue = frames();
  const seen: number[] = [];
  glide({ now: () => time, frame: queue.frame }, (share) => seen.push(share));
  for (const at of [1000, 1100, 1250, 1700, 1800]) {
    time = at;
    queue.run();
  }
  expect(seen).toEqual([0, 0.2, 0.5, 1]);
});
