// A small hierarchy side by side that fits the view at full size: its nodes stay by those they are joined with.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { drawHierarchy } from "./hierarchy.ts";

test("in a small hierarchy that fits, a parent stands between its children and an only child by its parent", () => {
  const { places } = drawHierarchy(
    graph("a b c d", "b>a c>a d>b"),
    { direction: "RL" },
    {
      width: (text) => 7 * text.length,
      line: 16,
      view: { width: 800, height: 500 },
    },
  );
  const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => places.get(id)!.y);
  expect(a).toBeGreaterThan(Math.min(b, c));
  expect(a).toBeLessThan(Math.max(b, c));
  expect(Math.abs(d - b)).toBeLessThan(Math.abs(d - c));
});
