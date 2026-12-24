// How much room the names of a hierarchy are given, side by side.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { ranked, widthOf } from "../../../test/ranks-places.ts";

const sideways = { direction: "RL" } as const;

// Words of four letters
const words = (count: number) => Array.from({ length: count }, () => "mmmm");

test("one below the other, the first node of the data has its long name in three lines as another has", () => {
  const { nodes, edges } = graph(
    "a b r a1 b1",
    "a>r:is_a b>r:is_a a1>a:is_a b1>b:is_a",
  );
  const long = words(18).join(" ");
  const data = {
    nodes: nodes.map(({ id }) => ({ id, label: id < "c" ? long : id })),
    edges,
  };
  const { names } = ranked(data, { direction: "BT" });
  expect(names.get("a")).toEqual(names.get("b"));
  expect(names.get("a")).toMatchObject({
    lines: 3,
    width: widthOf(words(6).join(" ")),
  });
});

const roomOf = (count: number) => {
  const { nodes, edges } = graph("r a b", "a>r:is_a b>r:is_a");
  const long = words(count).join(" ");
  const data = {
    nodes: nodes.map(({ id }) => ({ id, label: id === "a" ? long : id })),
    edges,
  };
  return ranked(data, sideways).names.get("a")!;
};

test("names too long for one line have two, and none is wider than the widest, however long it is", () => {
  const [some, more, most] = [20, 30, 60].map(roomOf);
  expect([some, more, most].map(({ lines }) => lines)).toEqual([2, 2, 2]);
  expect(some.width).toBeLessThanOrEqual(widthOf(words(10).join(" ")));
  expect(more.width).toBe(most.width);
  expect(most.width).toBeLessThan(widthOf(words(15).join(" ")));
});
