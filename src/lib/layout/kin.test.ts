// What the middle of the radial layout ranks under stands above it, as long as there is room for that.
import { expect, test } from "vitest";
import type { GraphEdge } from "../types.ts";
import { data, placesOf } from "../../../test/column-graphs.ts";
import { arrange } from "./layout.ts";

const isA = (source: string, target: string): GraphEdge => ({
  source,
  target,
  type: "is_a",
});

const isAbove = ({ x, y }: { x: number; y: number }) =>
  Math.abs(x) < 1 && y > 0;

// `m` under `p` under `q`, and so many more under `p`: they could only stand beside `m` if `p` did, too
test.each([
  [2, "as many as the two above", true],
  [3, "more than the two above", false],
])(
  "with %i nodes that hang on those above the middle alone, %s, they stand above it: %s",
  (count, _, isUp) => {
    const others = Array.from({ length: count }, (_, i) => isA(`o${i}`, "p"));
    const places = placesOf([isA("m", "p"), isA("p", "q"), ...others]);
    expect(isAbove(places.get("p")!)).toBe(isUp);
  },
);

test.each([
  [40, true],
  [41, false],
])("a chain of %i over the middle stands above it: %s", (count, isUp) => {
  const ids = ["m", ...Array.from({ length: count }, (_, i) => `p${i}`)];
  const edges = ids.slice(1).map((id, i) => isA(ids[i], id));
  const { places } = arrange(data(edges), "radial", { center: ["m"] });
  expect(isAbove(places.get("p0")!)).toBe(isUp);
});
