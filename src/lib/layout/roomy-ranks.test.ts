import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { drawHierarchy } from "./hierarchy.ts";

const width = (text: string) => 6.6 * text.length;

test("one below the other, a rank with room has its names beside each other where the whole is drawn smaller", () => {
  // `a` to `d` need little of the width, which the many below `d` take
  const wide = Array.from({ length: 20 }, (_, i) => `d${i}`);
  const ranks = ["a", "b", "c", "d"];
  const { nodes, edges } = graph(
    [
      "top",
      ...ranks,
      "a0",
      "b0",
      "c0",
      ...wide,
      ...wide.map((id) => `${id}x`),
    ].join(" "),
    [
      ...ranks.map((id) => `${id}>top:is_a`),
      ...["a0>a", "b0>b", "c0>c"].map((edge) => `${edge}:is_a`),
      ...wide.flatMap((id) => [`${id}>d:is_a`, `${id}x>${id}:is_a`]),
      // Leaves of several parents hang beside none of them
      ...wide.slice(1).map((id, i) => `${wide[i]}x>${id}:is_a`),
    ].join(" "),
  );
  const { places } = drawHierarchy(
    { nodes: nodes.map(({ id }) => ({ id, label: `Concept ${id}` })), edges },
    { hierarchyTypes: ["is_a"], direction: "BT" },
    { width, line: 16, view: { width: 820, height: 560 } },
  );
  const all = [...places.values()].map(({ x }) => x);
  const scale = 760 / (Math.max(...all) - Math.min(...all));
  expect(scale).toBeLessThan(0.5);
  const row = ranks.map((id) => places.get(id)!.x).sort((a, b) => a - b);
  // The name and the dots at both its ends, which are smaller then
  row
    .slice(1)
    .forEach((x, i) =>
      expect((x - row[i]) * scale).toBeGreaterThan(10 + width("Concept a")),
    );
});
