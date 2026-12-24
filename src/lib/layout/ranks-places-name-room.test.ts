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

test.each([20, 30, 60])(
  "a name of %i words, too long for one line, has two lines that are as wide as a name may be",
  (count) => {
    const { nodes, edges } = graph("r a b", "a>r:is_a b>r:is_a");
    const long = words(count).join(" ");
    const data = {
      nodes: nodes.map(({ id }) => ({ id, label: id === "a" ? long : id })),
      edges,
    };
    const { lines, width } = ranked(data, sideways).names.get("a")!;
    expect(lines).toBe(2);
    // As wide as its half, or cut at the widest
    expect(width).toBe(Math.min(320, widthOf(words(count / 2).join(" "))));
  },
);
