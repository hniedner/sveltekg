// A force graph that grows again and again keeps its picture.
import { expect, test } from "vitest";
import { Positions } from "./positions.ts";
import { boxOf, type Places } from "./place.ts";
import { distance, expansions, median } from "../../../test/graphs.ts";
import { apartDots } from "../../../test/picture-checks.ts";

function rest(positions: Positions): Places {
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
  return new Map(positions.follow());
}

// How far the nodes of `before` have gone, as shares of the size of the picture
function moved(before: Places, now: Places): number[] {
  const { x, y } = boxOf(before);
  const size = Math.max(x[1] - x[0], y[1] - y[0]);
  return [...before].map(([id, place]) => distance(place, now.get(id)!) / size);
}

test.each(
  [
    [40, 4, 1],
    [100, 6, 1],
    [100, 6, 2],
    [150, 6, 3],
    [200, 10, 3],
  ].map(([count, more, seed]) => ({ count, more, seed })),
)(
  "of $count nodes that grows by $more three times, seed $seed, every node stays near where it stood",
  ({ count, more, seed }) => {
    const at = expansions(count, more, count + 3 * more, seed);
    const positions = new Positions();
    positions.update(at(count), "force", {});
    let last = rest(positions);
    for (const time of [1, 2, 3]) {
      positions.update(at(count + time * more), "force", {});
      const next = rest(positions);
      const gone = moved(last, next);
      expect(median(gone), `time ${time}`).toBeLessThan(0.05);
      expect(Math.max(...gone), `time ${time}`).toBeLessThan(0.25);
      last = next;
    }
  },
);

test("a small graph that grows makes room: what stood gives way a little, and no dot is on a dot", () => {
  let most = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const at = expansions(20, 6, 38, seed);
    const positions = new Positions();
    positions.update(at(20), "force", {});
    let last = rest(positions);
    for (const size of [26, 32, 38]) {
      positions.update(at(size), "force", {});
      const next = rest(positions);
      most = Math.max(most, ...moved(last, next));
      // A node's radius is 10
      const dots = [...next].map(([id, place]) => ({ id, r: 10, ...place }));
      expect(apartDots(dots), `seed ${seed}, ${size} nodes`).toEqual([]);
      last = next;
    }
  }
  expect(most).toBeGreaterThan(0);
  expect(most).toBeLessThan(0.25);
});

test("a small graph settles sooner after growth the more of it stood already", () => {
  const at = expansions(20, 4, 40, 1);
  const stepsFrom = (stood: number) => {
    const positions = new Positions();
    positions.update(at(stood), "force", {});
    rest(positions);
    positions.update(at(40), "force", {});
    let steps = 0;
    for (; positions.run; steps += 1) {
      positions.run.step();
      positions.follow();
    }
    return steps;
  };
  expect(stepsFrom(36)).toBeLessThan(0.8 * stepsFrom(20));
});
