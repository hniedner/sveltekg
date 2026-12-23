// The nodes on their way, frame by frame, to where a change of the graph or a layout that is computed leads them.
import { expect, test } from "vitest";
import { layOut } from "./layout.ts";
import type { Places } from "./place.ts";
import { Positions } from "./positions.ts";
import { follow } from "./settle.ts";
import { frames, runFrames } from "../../../test/frames.ts";
import { distance, graph, spot } from "../../../test/graphs.ts";

const small = graph("r a b c", "a>r b>r c>r");
const opened = graph("r a b c c1 c2 c3", "a>r b>r c>r c1>c c2>c c3>c");

test("while the force layout is computed each frame has the nodes where they are by then, and the last says so", () => {
  const positions = new Positions();
  const { positions: places } = positions.update(small, "force", {});
  const queue = frames();
  let time = 0;
  const seen: { a: unknown; done: boolean }[] = [];
  // Each look at the clock is 1 ms later, so a frame takes a few steps
  follow(
    positions,
    { now: () => (time += 1), frame: queue.frame },
    (now, done) => {
      expect(now).toBe(places);
      seen.push({ a: now.get("a"), done });
    },
  );
  runFrames(queue);
  expect(seen.length).toBeGreaterThan(2);
  expect(seen[1].a).not.toEqual(seen[0].a);
  expect(seen.map(({ done }) => done)).toEqual(
    seen.map((_, i) => i === seen.length - 1),
  );
  expect([...places]).toEqual([...layOut(small, "force", {})]);
  expect(positions.moving).toBeUndefined();
});

// A hierarchy that has grown, with its nodes about to go to their new places
function growing() {
  const positions = new Positions();
  positions.update(small, "hierarchy", {});
  const { positions: places } = positions.update(opened, "hierarchy", {});
  const end = new Map(places);
  positions.settle(false);
  return { positions, start: new Map(places), end };
}

// The furthest that a node is from where it is in the other
const apart = (a: Places, b: Places) =>
  Math.max(...[...a].map(([id, place]) => distance(place, spot(b)(id))));

test("after a change the nodes glide for half a second, and the last frame says that they have arrived", () => {
  const { positions, start, end } = growing();
  const queue = frames();
  let time = 1000;
  const seen: { places: Places; done: boolean }[] = [];
  follow(positions, { now: () => time, frame: queue.frame }, (places, done) =>
    seen.push({ places: new Map(places), done }),
  );
  for (time of [1000, 1250, 1600]) queue.run();
  expect(queue.run()).toBe(false);
  expect(seen.map(({ done }) => done)).toEqual([false, false, true]);
  const [first, half, last] = seen.map(({ places }) => places);
  expect(apart(first, start)).toBe(0);
  expect(apart(half, start)).toBeGreaterThan(10);
  expect(apart(half, end)).toBeGreaterThan(10);
  expect(apart(last, end)).toBe(0);
  expect(positions.moving).toBeUndefined();
});

test("a glide ends as slowly as it begins, and never turns back", () => {
  const { positions, start, end } = growing();
  const whole = distance(spot(start)("c1"), spot(end)("c1"));
  const gone = [0.1, 0.4, 0.5, 0.6, 0.9].map(
    (share) =>
      distance(spot(positions.glide(share)!)("c1"), spot(start)("c1")) / whole,
  );
  expect(gone).toEqual([...gone].sort((a, b) => a - b));
  expect(gone[0]).toBeLessThan(0.1);
  expect(gone[0] + gone[4]).toBeCloseTo(1);
  expect(gone[1] + gone[3]).toBeCloseTo(1);
  expect(gone[2]).toBeCloseTo(0.5);
});
