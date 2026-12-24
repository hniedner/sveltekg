// Which names come first: rank by rank from the root, within a rank those with more below them, and hubs first where no
// node hangs on another.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { namingOf } from "./naming.ts";

/** `child<parent`, words apart */
const hung = (words: string) =>
  new Map(words.split(" ").map((word) => word.split("<") as [string, string]));

test("ranks go one after another, and in each those with more below them come first, however the data list them", () => {
  // Under the root: `few` with three leaves, `deep` over a chain of one and three leaves
  const parents = hung(
    "few<root deep<root f1<few f2<few f3<few mid<deep d1<mid d2<mid d3<mid",
  );
  const data = graph("d3 d2 d1 mid f3 f2 f1 few deep root");
  const { order, ranks } = namingOf(data, { parents });
  expect(order.slice(0, 3)).toEqual(["root", "deep", "few"]);
  expect(order.map((id) => ranks.get(id))).toEqual([
    0, 1, 1, 2, 2, 2, 2, 3, 3, 3,
  ]);
  expect(order[3]).toBe("mid");
});

test("of two roots the one with more below it comes first", () => {
  const parents = hung("a<small b<large c<large");
  const { order } = namingOf(graph("small a b c large"), { parents });
  expect(order.slice(0, 2)).toEqual(["large", "small"]);
});

test("a node whose parent is not shown stands as a root, and a parent that is not shown has no part", () => {
  const parents = hung("b<a c<b d<hidden hidden<a e<d");
  const naming = namingOf(graph("e d c b a"), { parents });
  expect(naming.parents).toEqual(hung("b<a c<b e<d"));
  expect(naming.order.slice(0, 2)).toEqual(["a", "d"]);
  expect(Object.fromEntries(naming.ranks)).toEqual({
    ...{ a: 0, d: 0, b: 1, e: 1, c: 2 },
  });
});

test("where no node hangs on another, the one with the most neighbours comes first", () => {
  const data = graph("a b c d hub", "a>hub b>hub hub>c a>b d>hub");
  const { order, ranks, parents } = namingOf(data);
  expect(order[0]).toBe("hub");
  expect(order.at(-1)).toMatch(/^[cd]$/);
  expect([ranks.size, parents.size]).toEqual([0, 0]);
});
