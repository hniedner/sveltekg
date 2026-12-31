// What a change of the data is to the arrangement: when it is one at all, and where new nodes start.
import { expect, test } from "vitest";
import type { LayoutFunction } from "../types.ts";
import { layOut } from "./layout.ts";
import { placeNew, usualGap } from "./place-new.ts";
import { Positions } from "./positions.ts";
import { graph } from "../../../test/graphs.ts";

const ids = "a b c d";
const edges = "b>a c>a d>c";
const data = graph(ids, edges);
const more = graph(`${ids} e f`, `${edges} e>c f>c`);
const most = graph(`${ids} e f g h`, `${edges} e>c f>c g>f h>f`);

const diagonal: LayoutFunction = ({ nodes }) =>
  new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 50 * i }]));

function toEnd(positions: Positions) {
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
}

test("force: new nodes start at the spacing of the last whole layout at its end, however often the graph has grown since", () => {
  const positions = new Positions();
  const first = positions.update(data, "force", {}).positions;
  toEnd(positions);
  const gap = usualGap(first);
  const before = new Map(first);
  const grown = positions.update(more, "force", {}).positions;
  expect(grown).toEqual(placeNew(more, before, gap));
  toEnd(positions);
  const then = new Map(grown);
  expect(usualGap(then)).not.toBeCloseTo(gap);
  expect(positions.update(most, "force", {}).positions).toEqual(
    placeNew(most, then, gap),
  );
});

test("the first force layout is computed in frames also without motion", () => {
  const positions = new Positions();
  const { positions: places } = positions.update(data, "force", {});
  expect(positions.settle(true)).toBe(false);
  expect(positions.run).toBeDefined();
  expect([...places]).not.toEqual([...layOut(data, "force", {})]);
});

test("the full layouts are counted, not the changes that keep the graph", () => {
  const positions = new Positions();
  const counts = (
    [
      [data, "grid"],
      [more, "grid"],
      [more, "radial"],
      [data, "radial"],
    ] as const
  ).map(([of, layout]) => {
    positions.update(of, layout, {});
    return positions.layout;
  });
  expect(counts).toEqual([1, 1, 2, 2]);
});

test("hierarchy: the direction there is by default, asked for by its name, changes nothing", () => {
  const positions = new Positions();
  const { positions: places } = positions.update(data, "hierarchy", {});
  const next = positions.update(data, "hierarchy", { direction: "auto" });
  expect(next.fit).toBe(false);
  expect(next.positions).toBe(places);
});

test("a node that takes the place of another in the data, neither with an edge, has a place", () => {
  const positions = new Positions();
  positions.update(graph("a b old", "b>a"), "grid", {});
  const { positions: places } = positions.update(
    graph("a b new", "b>a"),
    "grid",
    {},
  );
  expect([...places.keys()]).toEqual(["a", "b", "new"]);
});

const never: LayoutFunction = () => new Promise(() => {});

test.each([
  ["with a layout that answers at once is a change that settles", diagonal],
  ["whose first layout is still awaited is none: nobody has seen it", never],
])("own layout: growth of a graph %s", (_, layout) => {
  const positions = new Positions();
  positions.update(data, layout, {});
  expect(positions.settle(false)).toBe(false);
  positions.update(more, layout, {});
  expect(positions.settle(false)).toBe(layout === diagonal);
});

test("own layout: an edge that gets another type has the function asked again", () => {
  const asked: (string | undefined)[] = [];
  const layout: LayoutFunction = (of, options, room) => {
    asked.push(of.edges[0].type);
    return diagonal(of, options, room);
  };
  const positions = new Positions();
  for (const type of ["is_a", "is_a", "part_of"])
    positions.update(graph("a b c", `b>a:${type} c>a`), layout, {});
  expect(asked).toEqual(["is_a", "part_of"]);
});

test("own layout: a node that was dragged and is gone is placed by the answer when it comes back", () => {
  const dropped = { x: 7000, y: -9000 };
  const positions = new Positions();
  const show = (of: typeof data) => {
    const { positions: places } = positions.update(of, diagonal, {});
    positions.settle(true);
    return places;
  };
  show(more);
  positions.move("f", dropped);
  expect(show(more).get("f")).toEqual(dropped);
  show(data);
  expect(show(more).get("f")).not.toEqual(dropped);
});

test("own layout: what was unusable in the last answer is not said while the graph is laid out anew", () => {
  const partly: LayoutFunction = (of, { center }) =>
    center ? new Promise(() => {}) : new Map([["a", { x: 0, y: 0 }]]);
  const positions = new Positions();
  positions.update(data, partly, {});
  expect(positions.issues).toHaveLength(3);
  positions.update(data, partly, { center: ["b"] });
  expect(positions.awaited).toBe("anew");
  expect(positions.issues).toEqual([]);
});
