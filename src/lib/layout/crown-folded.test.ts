// What ranks above the middle of the radial layout in a narrow view: in one column, with steps.
import { expect, test } from "vitest";
import { wholeView } from "../../../test/whole-view.ts";
import { runThrough, brokenLines } from "../../../test/picture-checks.ts";
import { VIEWS } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";
import { arrange } from "./layout.ts";

/** `pairs`: each "low>high", the higher one ranking above the lower one; names too long for two columns */
const dataOf = (pairs: string): GraphData => {
  const edges = pairs.split(" ").map((pair) => {
    const [source, target] = pair.split(">");
    return { source, target, type: "is_a" };
  });
  const ids = new Set(edges.flatMap(({ source, target }) => [source, target]));
  return {
    nodes: [...ids].map((id) => ({ id, label: `the long name of ${id}` })),
    edges,
  };
};

const BELOW = "u>m v>m w>m x>m y>m z>m";

const SEEN = {
  width: (text: string) => 7 * text.length,
  line: 16,
  view: VIEWS.narrow,
};

const drawn = (pairs: string) => {
  const data = dataOf(`${pairs} ${BELOW}`);
  const { places, parents } = arrange(data, "radial", { center: ["m"] }, SEEN);
  return { at: (id: string) => places.get(id)!, parents: parents! };
};

test.each([
  ["the far one named first", "m>a a>b b>top a>top"],
  ["the near one named first", "m>a a>top a>b b>top"],
])("a node with two over it hangs under the nearer one, %s", (_, pairs) => {
  const { at, parents } = drawn(pairs);
  expect([parents.get("a"), parents.get("b")]).toEqual(["b", "top"]);
  expect(at("top").y).toBeGreaterThan(at("b").y);
  expect(at("b").y).toBeGreaterThan(at("a").y);
});

test("what hangs on one above the middle alone stands under that one, a step to its right", () => {
  // The middle does not lead to c
  const { at, parents } = drawn("m>a a>top c>a d>c");
  for (const [id, over] of [
    ["c", "a"],
    ["d", "c"],
  ]) {
    expect(parents.get(id)).toBe(over);
    expect(at(id).y).toBeLessThan(at(over).y);
    expect(at(id).x).toBeGreaterThan(at(over).x);
  }
});

test("the middle stands as far from the rows above it as from those below", () => {
  const { at } = drawn("m>a a>b m>c c>b");
  const above = Math.min(at("a").y, at("c").y);
  expect(above - at("m").y).toBeCloseTo(at("m").y - at("u").y);
});

// The way down to the middle comes last under each node, so no line to it passes the dots of what hangs there too
test.each([
  ["a second branch named after", "m>a a>top b>top m>b c>top"],
  ["branches on branches", "m>a a>p p>top q>p r>top s>q m>q"],
  ["a circle above the middle", "m>a a>b b>c c>a c>top"],
  ["two ways that meet", "m>a m>b a>c b>c c>top d>c"],
])("%s: every line ends on its nodes and passes no other", (_, pairs) => {
  const view = wholeView(dataOf(`${pairs} ${BELOW}`), {
    view: VIEWS.narrow,
    layout: "radial",
    options: { center: ["m"] },
  });
  const [lines, dots] = [view.lines(), view.dots()];
  expect(brokenLines(lines, dots)).toEqual([]);
  expect(runThrough(lines, dots)).toEqual([]);
});

// An application's ids may be any text
test.each([
  ["in the middle", "m"],
  ["above the middle", "a"],
  ["at the top", "top"],
])("a node %s is drawn alike with the empty text as its id", (_, id) => {
  const data = dataOf(`m>a a>top b>top ${BELOW}`);
  const renamed = (one: string) => (one === id ? "" : one);
  const nodes = data.nodes.map((node) => ({ ...node, id: renamed(node.id) }));
  const edges = data.edges.map(({ source, target, type }) => ({
    ...{ source: renamed(source), target: renamed(target), type },
  }));
  const named = arrange(data, "radial", { center: ["m"] }, SEEN);
  const center = [renamed("m")];
  const emptied = arrange({ nodes, edges }, "radial", { center }, SEEN);
  expect([...emptied.places]).toEqual(
    [...named.places].map(([one, place]) => [renamed(one), place]),
  );
  expect([...emptied.parents!]).toEqual(
    [...named.parents!].map(([one, over]) => [renamed(one), renamed(over)]),
  );
});
