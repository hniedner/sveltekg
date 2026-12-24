// Ranks one below the other: the names of leaves at both sides of a line have their room, and a long edge takes little.
import { expect, test } from "vitest";
import { runThrough } from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";
import { drawHierarchy } from "./hierarchy.ts";

const edgesOf = (words: string) =>
  words.split(" ").map((word) => {
    const [source, target] = word.split(">");
    return { source, target };
  });

const data = (words: string) => {
  const edges = edgesOf(words);
  const ids = edges.flatMap(({ source, target }) => [source, target]);
  const nodes = [...new Set(ids)].map((id) => ({
    id,
    label: `${"wordy ".repeat(2)}${id}`,
  }));
  return { nodes, edges };
};

const leaves = (parent: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${parent}.${i}>${parent}`).join(" ");

const drawn = (words: string) =>
  wholeView(data(words), {
    view: { width: 1280, height: 720 },
    layout: "hierarchy",
    options: { direction: "BT" },
  });

test("under two nodes with many leaves each, every name shows", () => {
  const graph = `a>r b>r ${leaves("a", 30)} ${leaves("b", 30)}`;
  expect(drawn(graph).names()).toHaveLength(data(graph).nodes.length);
});

test("beside a node with few leaves and one with many, no line runs through a dot", () => {
  const graph = `a>r b>r ${leaves("a", 3)} ${leaves("b", 14)}`;
  const it = drawn(graph);
  expect(runThrough(it.lines(), it.dots())).toEqual([]);
});

test("a long edge takes little room in the ranks it passes, however long the names under its end", () => {
  const words = `b>r c>b d>c h>d h>r x>r x1>x ${leaves("h", 8)}`;
  const { nodes, edges } = data(words);
  // How far a node beside the edge stands from the chain, by the names at its end
  const apart = (long: string) => {
    const named = nodes.map(({ id }) => ({
      id,
      label: id.startsWith("h.") ? `${long}${id}` : id,
    }));
    const { places } = drawHierarchy(
      { nodes: named, edges },
      { direction: "BT" },
      {
        width: (text) => 7 * text.length,
        line: 16,
        view: { width: 1280, height: 720 },
      },
    );
    return Math.abs(places.get("x")!.x - places.get("b")!.x);
  };
  expect(apart("a name of very many words ".repeat(4))).toBeLessThan(
    2 * apart(""),
  );
});
