// The rings of a large radial layout, as the graph grows.
import { expect, test } from "vitest";
import { median, random } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import { Positions } from "./positions.ts";

// So many nodes in the middle, others that hang on one another round them, and some that hang on none
function ringed(size: number, centres: number, loose: number): GraphData {
  const next = random(7);
  const ids = Array.from({ length: size - loose }, (_, i) => `n${i}`);
  const alone = Array.from({ length: loose }, (_, i) => `loose${i}`);
  return {
    nodes: [...ids, ...alone].map((id) => ({ id, label: id })),
    edges: ids.slice(1).map((source, i) => ({
      source,
      target: ids[i < centres - 1 ? i : Math.floor(next() ** 2 * (i + 1))],
      type: "is_a",
    })),
  };
}

test.each([
  ["with nodes that hang on none", 1, 30],
  ["round two nodes", 2, 0],
  ["round three nodes", 3, 0],
])("rings %s stay where they are as one node is added", (_, centres, loose) => {
  const data = ringed(150, centres, loose);
  const center = Array.from({ length: centres }, (_, i) => `n${i}`);
  const positions = new Positions();
  const before = new Map(
    positions.update(data, "radial", { center }).positions,
  );
  const added = {
    nodes: [...data.nodes, { id: "new", label: "new" }],
    edges: [...data.edges, { source: "new", target: "n9", type: "is_a" }],
  };
  const after = positions.update(added, "radial", { center }).positions;
  const moves = data.nodes.map(({ id }) => {
    const [from, to] = [before.get(id)!, after.get(id)!];
    return Math.hypot(to.x - from.x, to.y - from.y);
  });
  // Two nodes of a ring are 60 apart
  expect(median(moves)).toBeLessThan(30);
  expect(Math.max(...moves)).toBeLessThan(600);
});
