// When the radial layout changes from columns to rings and back, as a graph grows and shrinks.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { Positions } from "./positions.ts";

// So many around one in the middle, and `loose` that nothing leads to
const star = (count: number, loose = 0): GraphData => {
  const ids = Array.from({ length: count - 1 }, (_, i) => `n${i}`);
  const alone = Array.from({ length: loose }, (_, i) => `loose${i}`);
  return {
    nodes: ["middle", ...ids, ...alone].map((id) => ({ id, label: id })),
    edges: ids.map((source) => ({ source, target: "middle", type: "is_a" })),
  };
};

// The form at each count of nodes, one graph after another
function formsOf(counts: readonly number[], loose = 0): string[] {
  const positions = new Positions();
  return counts.map((count) => {
    const data = star(count, loose);
    const { positions: places } = positions.update(data, "radial", {});
    const middle = places.get("middle")!;
    // Those that nothing leads to stand below, in rows of their own
    const aside = [...places]
      .filter(([id]) => !id.startsWith("loose"))
      .map(([, { x }]) => Math.round(x - middle.x));
    return new Set(aside).size <= 5 ? "columns" : "rings";
  });
}

test.each([
  [100, "columns"],
  [102, "rings"],
])("from the start %i nodes stand in %s", (count, form) => {
  expect(formsOf([count])).toEqual([form]);
});

test("a graph that grows keeps its columns up to 120 nodes, and one that shrinks its rings down to 80", () => {
  expect(formsOf([95, 101, 110, 120, 125])).toEqual([
    ...["columns", "columns", "columns", "columns", "rings"],
  ]);
  expect(formsOf([125, 110, 95, 85, 75])).toEqual([
    ...["rings", "rings", "rings", "rings", "columns"],
  ]);
});

test.each<[string, number[], string[]]>([
  ["from the start", [100], ["columns"]],
  ["grown to 120", [95, 120], ["columns", "columns"]],
  ["shrunk to 80", [125, 80], ["rings", "columns"]],
])(
  "a node that nothing leads to counts for nothing: %s",
  (_, counts, forms) => {
    expect(formsOf(counts, 1)).toEqual(forms);
  },
);

test("where one form takes the place of the other the whole graph is to be shown, and else the view stays", () => {
  const positions = new Positions();
  const fits = [95, 110, 121, 125, 85, 79].map(
    (count) => positions.update(star(count), "radial", {}).fit,
  );
  expect(fits).toEqual([true, false, true, false, false, true]);
});
