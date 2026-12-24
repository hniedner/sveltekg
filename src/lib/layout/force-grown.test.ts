// A force graph that grows again and again keeps its picture.
import { expect, test } from "vitest";
import { Positions } from "./positions.ts";
import { boxOf, type Places } from "./place.ts";
import { distance, expansions, median } from "../../../test/graphs.ts";
import { apartDots, runThrough } from "../../../test/picture-checks.ts";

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

test.each(
  [
    [12, 4, 12],
    [20, 6, 10],
    [30, 8, 2],
    [10, 10, 8],
  ].map(([count, more, seed]) => ({ count, more, seed })),
)(
  "a small graph of $count nodes that grows by $more three times, seed $seed, makes room for the new ones: no dot on a dot, no line through one",
  ({ count, more, seed }) => {
    const at = expansions(count, more, count + 3 * more, seed);
    const positions = new Positions();
    positions.update(at(count), "force", {});
    rest(positions);
    for (const time of [1, 2, 3]) {
      const data = at(count + time * more);
      positions.update(data, "force", {});
      const places = rest(positions);
      // A node's radius is 10
      const dots = [...places].map(([id, place]) => ({ id, r: 10, ...place }));
      const lines = data.edges.map(({ source, target }) => ({
        source,
        target,
        through: [places.get(source)!, places.get(target)!],
      }));
      expect(apartDots(dots), `time ${time}`).toEqual([]);
      expect(runThrough(lines, dots), `time ${time}`).toEqual([]);
    }
  },
);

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
