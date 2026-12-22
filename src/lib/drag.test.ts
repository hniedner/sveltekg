// A node goes with the pointer through whatever happens to the graph meanwhile.
import { expect, test } from "vitest";
import { Drag } from "./drag.ts";
import { Positions } from "./layout/positions.ts";
import { graph } from "../../test/graphs.ts";

const data = graph("a b c", "b>a c>a");

function dragged() {
  const positions = new Positions();
  const { positions: places } = positions.update(data, "grid", {});
  const start = { ...places.get("b")! };
  // Taken a little beside its middle
  const drag = new Drag(positions, "b", { x: start.x + 1, y: start.y + 2 });
  return { positions, start, drag };
}

test("the node keeps its distance to the pointer, and its place is there for the next drawing", () => {
  const { positions, start, drag } = dragged();
  expect(drag.to({ x: start.x + 11, y: start.y + 2 })).toEqual({
    x: start.x + 10,
    y: start.y,
  });
  expect(positions.update(data, "grid", {}).positions.get("b")).toEqual({
    x: start.x + 10,
    y: start.y,
  });
});

test("it goes on when the data grow", () => {
  const { positions, start, drag } = dragged();
  positions.update(graph("x a b c d", "b>a c>a d>a x>a"), "grid", {});
  expect(drag.to({ x: start.x + 1, y: start.y + 7 })).toEqual({
    x: start.x,
    y: start.y + 5,
  });
});

test.each<[string, (positions: Positions) => void]>([
  ["the node has left the data", (it) => it.update(graph("a c"), "grid", {})],
  ["the graph was laid out anew", (it) => it.update(data, "radial", {})],
  [
    "the graph was laid out anew the same way",
    (it) => {
      it.forget();
      it.update(data, "grid", {});
    },
  ],
])("it ends when %s", (_, change) => {
  const { positions, drag } = dragged();
  change(positions);
  const before = [...positions.update(data, "radial", {}).positions];
  expect(drag.to({ x: 500, y: 500 })).toBeUndefined();
  expect([...positions.update(data, "radial", {}).positions]).toEqual(before);
});
