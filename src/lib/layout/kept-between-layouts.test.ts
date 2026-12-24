// What `Positions` keeps from one change to the next: what it says of the picture, what a drag leaves to a graph that
// grows, and when what was asked for is asked again.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { GraphEdge } from "../types.ts";
import type { Place } from "./place.ts";
import { Positions } from "./positions.ts";
import { UNSEEN } from "./seen.ts";
import { graph, spot } from "../../../test/graphs.ts";

const EDGE: GraphEdge = { source: "a", target: "b" };

test("before anything is laid out nothing is said of a picture", () => {
  const positions = new Positions();
  expect(positions.drawn).toBeUndefined();
  expect(positions.of("a")).toBeUndefined();
  expect(positions.runOf(EDGE)).toEqual({});
});

test("of the application's own layout nothing is said of how edges run", () => {
  const positions = new Positions();
  const data = graph("a b", "a>b");
  const own = () =>
    new Map(data.nodes.map(({ id }, i) => [id, { x: i, y: 0 }]));
  positions.update(data, own, {});
  expect(positions.runOf(data.edges[0])).toEqual({});
});

test("an edge along which one node stands under another is a main one, whichever way it leads", () => {
  // `up` ranks above the middle, `kid` below it, and `other` hangs on `kid` as well as on the middle
  const data = graph("m up kid other", "m>up kid>m other>m kid>other");
  const positions = new Positions();
  positions.update(data, "radial", { center: ["m"] });
  const main = data.edges.map((edge) => positions.runOf(edge).isMain);
  expect(main).toEqual([true, true, true, false]);
});

const CENTER = { center: ["m"] };

// A middle under a parent, with neighbours of two kinds, of which `a0` has more each time it grows
function grown(children: number): GraphData {
  const near = ["a0", "a1", "a2", "b0", "b1", "b2"];
  const more = Array.from({ length: children }, (_, i) => `c${i}`);
  return graph(
    ["m", "up", ...near, ...more].join(" "),
    [
      "m>up:is_a",
      ...near.map((id) => `${id}>m:${id[0]}`),
      ...more.map((id) => `${id}>a0:is_a`),
    ].join(" "),
  );
}

const show = (positions: Positions, data: GraphData) => {
  positions.update(data, "radial", CENTER);
  positions.settle(true);
  return positions.follow()!;
};

test("a graph that grows after the middle was dragged away is laid out as if it had not been", () => {
  const [plain, dragged] = [new Positions(), new Positions()];
  show(plain, grown(0));
  show(dragged, grown(0));
  dragged.move("m", { x: 900, y: 700 });
  const from = (positions: Positions, data: GraphData) => {
    const at = spot(show(positions, data));
    const base = at("a1");
    return data.nodes
      .filter(({ id }) => id !== "m")
      .map(({ id }) => {
        const { x, y } = at(id);
        return `${id} ${Math.round(x - base.x)} ${Math.round(y - base.y)}`;
      });
  };
  for (const data of [grown(2), grown(4)])
    expect(from(dragged, data)).toEqual(from(plain, data));
  expect(dragged.of("m")).toEqual({ x: 900, y: 700 });
});

test("where every node was dragged, a graph that shrinks and grows again leaves them where they were put", () => {
  const positions = new Positions();
  const put = new Map<string, Place>();
  grown(1).nodes.forEach(({ id }, i) => put.set(id, { x: 40 * i, y: 90 }));
  show(positions, grown(1));
  put.forEach((place, id) => positions.move(id, place));
  for (const data of [grown(0), grown(2)]) {
    const at = spot(show(positions, data));
    for (const { id } of data.nodes) {
      const { x, y } = at(id);
      expect([Number.isFinite(x), Number.isFinite(y)]).toEqual([true, true]);
      if (id !== "c0" && id !== "c1") expect(at(id)).toEqual(put.get(id));
    }
  }
});

test.each(["radial", "hierarchy", "force", "concentric", "grid"] as const)(
  "%s: a change of the data is one that the drawing is told of, and the same data again are not",
  (layout) => {
    const positions = new Positions();
    positions.update(grown(0), layout, CENTER);
    while (positions.run) {
      positions.run.step();
      positions.follow();
    }
    positions.update(grown(2), layout, CENTER);
    expect(positions.settle(true)).toBe(true);
    positions.update(grown(2), layout, CENTER);
    expect(positions.settle(true)).toBe(false);
  },
);

test.each(["radial", "hierarchy", "force"] as const)(
  "%s: a graph that grows is said to have grown where the view is asked for, a new one is not",
  (layout) => {
    const positions = new Positions();
    const asked: boolean[] = [];
    positions.seen = (_, isGrown) => {
      asked.push(isGrown);
      return UNSEEN;
    };
    positions.update(grown(0), layout, CENTER);
    while (positions.run) {
      positions.run.step();
      positions.follow();
    }
    positions.update(grown(2), layout, CENTER);
    expect(asked).toEqual([false, true]);
  },
);

test("when the types that rank are named, `auto` is asked again which layout the data are of", () => {
  // A circle of three: nothing to rank by until the types are known
  const circle = graph("a b c", "a>b:is_a b>c:is_a c>a:is_a");
  const positions = new Positions();
  positions.update(circle, "auto", {});
  expect(positions.active).toBe("force");
  const next = positions.update(circle, "auto", { hierarchyTypes: ["is_a"] });
  expect(positions.active).toBe("hierarchy");
  expect(next.fit).toBe(true);
});
