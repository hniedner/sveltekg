// A node that the user drops while the force layout settles stays there, and the others settle around it.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { SeenForce } from "./force-seen.ts";
import { boxOf, type Place, type Places } from "./place.ts";
import { UNSEEN } from "./seen.ts";
import { distance, graph, median } from "../../../test/graphs.ts";

// A tree in which each node has three children
function tree(count: number) {
  const ids = Array.from({ length: count }, (_, i) => `n${i}`);
  const edges = ids.slice(1).map((id, i) => `${id}>n${Math.floor(i / 3)}`);
  return graph(ids.join(" "), edges.join(" "));
}

function finish(run: SeenForce): Places {
  while (!run.done) run.step();
  return run.places();
}

// A run that has taken so many steps
function after(count: number, steps: number): SeenForce {
  const run = new SeenForce(tree(count), UNSEEN);
  for (let step = 0; step < steps; step += 1) run.step();
  return run;
}

// A small graph ends with a node at a time finding its place, several times each: a run that is this near its end,
// so many steps for each node, is in the midst of that
function whileNaming(data: GraphData): SeenForce {
  let steps = 0;
  for (const whole = new SeenForce(data, UNSEEN); !whole.done; steps += 1)
    whole.step();
  const run = new SeenForce(data, UNSEEN);
  for (let left = steps - 8 * data.nodes.length; left > 0; left -= 1)
    run.step();
  return run;
}

test.each([
  ["a small", 40],
  ["a large", 120],
])(
  "in %s graph the neighbours of a node dropped far out come towards it",
  (_, count) => {
    const far: Place = { x: 2000, y: 1500 };
    const run = after(count, 0);
    run.hold("n5", far);
    const at = finish(run);
    const free = finish(after(count, 0));
    const fromFar = (places: Places) =>
      median(
        ["n1", "n16", "n17", "n18"].map((id) => distance(places.get(id)!, far)),
      );
    expect(at.get("n5")).toEqual(far);
    expect(fromFar(at)).toBeLessThan(0.8 * fromFar(free));
  },
);

test.each([
  ["the first", "a", "b"],
  ["the second", "b", "a"],
])(
  "%s of two nodes dropped beside the picture while names get room has the other come towards it",
  (_, dropped, other) => {
    const run = whileNaming(graph("a b", "a>b"));
    expect(run.done).toBe(false);
    const { x, y } = boxOf(run.places());
    const far: Place = { x: x[1] + 600, y: y[1] };
    const fromFar = (places: Places) => distance(places.get(other)!, far);
    const before = fromFar(run.places());
    run.hold(dropped, far);
    expect(fromFar(finish(run))).toBeLessThan(before - 150);
  },
);

test.each([
  ["another", "n7", "n20"],
  ["the first node, on another", "n0", "n20"],
  ["another, on the first node", "n20", "n0"],
])(
  "%s dropped on a node while names get room: nothing else jumps, and the one below gives way",
  (_, dropped, on) => {
    const run = whileNaming(tree(40));
    expect(run.done).toBe(false);
    const before = new Map(run.places());
    const place = before.get(on)!;
    run.hold(dropped, place);
    const now = new Map(run.places());
    expect(now.get(dropped)).toEqual(place);
    now.delete(dropped);
    before.delete(dropped);
    expect([...now]).toEqual([...before]);
    const at = finish(run);
    expect(at.get(dropped)).toEqual(place);
    const near = [...at].filter(
      ([id, other]) => id !== dropped && distance(other, place) < 20,
    );
    expect(near).toEqual([]);
  },
);

test.each([
  ["a small", 40],
  ["a large", 120],
])(
  "after a drop, %s graph is not turned or stretched anew when its forces end",
  (_, count) => {
    const run = after(count, 0);
    run.hold("n5", { x: 300, y: 200 });
    let last = run.places();
    let jump = 0;
    // From the second half of the forces on, no step moves most nodes by much: a turn would
    for (let step = 0; step < 450 && !run.done; step += 1) {
      run.step();
      const at = run.places();
      if (step > 200)
        jump = Math.max(
          jump,
          median([...at].map(([id, place]) => distance(place, last.get(id)!))),
        );
      last = at;
    }
    expect(jump).toBeLessThan(20);
  },
);

test("a run that is done does nothing further", () => {
  const run = after(40, 0);
  const at = [...finish(run)];
  for (let step = 0; step < 500; step += 1) run.step();
  expect(run.done).toBe(true);
  expect([...run.places()]).toEqual(at);
});
