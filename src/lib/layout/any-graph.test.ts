// Graphs of no particular shape, as data from anywhere may have: each layout answers with a place for every node.
import { expect, test } from "vitest";
import { graph, random } from "../../../test/graphs.ts";
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { arrange, type LayoutName } from "./layout.ts";
import { UNSEEN } from "./seen.ts";

const view = { width: 1000, height: 600 };

// The nodes without a place, by their ids
function lostIn(data: GraphData, name: LayoutName, more: LayoutOptions) {
  const { places } = arrange(data, name, more, { ...UNSEEN, view });
  const isLost = ({ x, y } = { x: NaN, y: NaN }) => !Number.isFinite(x + y);
  return data.nodes.map(({ id }) => id).filter((id) => isLost(places.get(id)));
}

// Two means of places are equal here but for their last digits: once they put two lines in another order in one rank
// than in the next, and there was no such picture
test("lines whose goals are equal but for the last digit keep one order through all ranks", () => {
  const { edges } = graph(
    "",
    "n13>n8 n6>n13 n0>n2 n3>n14 n0>n18 n4>n26 n6>n23 n1>n24 n21>n17 n7>n2 n21>n11 n2>n21 n18>n24 n0>n10 n10>n14 n0>n14 n26>n19 n0>n17 n6>n3 n1>n16 n2>n4 n11>n18 n19>n7 n15>n13 n16>n23 n9>n17",
  );
  const numbers = [
    0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 21, 23, 24,
    26,
  ];
  const nodes = numbers.map((n) => ({ id: `n${n}`, label: `node ${n}` }));
  expect(lostIn({ nodes, edges }, "hierarchy", {})).toEqual([]);
});

function anyGraph(seed: number): GraphData {
  const next = random(seed);
  const nodes = Array.from({ length: 8 + Math.floor(next() * 53) }, (_, i) => ({
    id: `n${i}`,
    label: `node ${i}`,
  }));
  const any = () => nodes[Math.floor(next() * nodes.length)].id;
  const count = Math.floor(nodes.length * (0.8 + next()));
  const edges = Array.from({ length: count }, () => ({
    source: any(),
    target: any(),
  }));
  return { nodes, edges };
}

test.each([
  ["hierarchy", 20],
  ["radial", 20],
  // It takes much longer, and reads no direction
  ["force", 2],
  ["concentric", 20],
  ["grid", 20],
] as const)(
  "%s has a place for every node of %d graphs of any shape",
  (name, count) => {
    for (let seed = 1; seed <= count; seed += 1)
      for (const direction of ["BT", "LR"] as const)
        expect(lostIn(anyGraph(seed), name, { direction })).toEqual([]);
  },
);
