// The picture that was there, which stays where a layout of the application's own fails and `force` cannot take over,
// and what a graph that keeps its picture waits for. Nothing here loads `force` or `radial`.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import type { LayoutFunction } from "../types.ts";
import { Positions } from "./positions.ts";
import { needed, type State } from "./state.ts";
import { asked } from "./wanted.ts";

const data = graph("a b c d", "b>a c>a d>c");

const failing: LayoutFunction = () => {
  throw new Error("no layout");
};
const unanswered: LayoutFunction = () => new Promise(() => undefined);

/** A graph on a circle, which the application then gives to a layout of its own */
function circle() {
  const positions = new Positions();
  const { positions: places } = positions.update(data, "concentric", {});
  return { positions, before: [...places] };
}

/** `force` is not to be had, and the next layout of the application's own fails */
function fails(positions: Positions) {
  positions.isForceRefused = true;
  return [...positions.update(data, failing, {}).positions];
}

test.each<[string, (positions: Positions) => unknown]>([
  ["at once", () => undefined],
  [
    "after another one that has not answered",
    (positions) => positions.update(data, unanswered, {}),
  ],
  ["after the graph was to be laid out anew", (its) => its.forget()],
])(
  "where the application's layout fails %s and force cannot take over, the picture there was is back",
  (_, first) => {
    const { positions, before } = circle();
    first(positions);
    expect(fails(positions)).toEqual(before);
    expect(positions.isBare).toBe(false);
  },
);

test("a graph that keeps its picture waits for no other layout, also where another would be chosen for it now", () => {
  const places = new Map(data.nodes.map(({ id }) => [id, { x: 0, y: 0 }]));
  const last: State = {
    ...{ data, active: "grid", positions: places, gap: 1, center: [] },
    wanted: asked("auto", "grid", {}),
  };
  // A graph with a loop, for which `auto` would choose `radial`
  const loop = graph("a b c d", "b>a c>b a>c d>c");
  expect(needed(last, loop, "auto", {}, false)).toBeUndefined();
  expect(needed(undefined, loop, "auto", {}, false)).toBe("radial");
});
