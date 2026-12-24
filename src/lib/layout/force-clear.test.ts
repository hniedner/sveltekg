// A small force graph as it is shown whole: its nodes move as far as it takes to clear the picture.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import { scattered, SHAPES, VIEWS } from "../../../test/made-up.ts";
import {
  apartDots,
  onDots,
  onEachOther,
  runThrough,
} from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";

test.each<[string, GraphData]>([
  ["scattered, seed 3", scattered(3)],
  ["scattered, seed 6", scattered(6)],
  ["scattered, seed 11", scattered(11)],
  ["scattered, seed 25", scattered(25)],
  ["scattered, seed 28", scattered(28)],
  ["17 nodes, some with two parents", SHAPES.twoParents(17)],
])(
  "%s: every node has its name, nothing lies on a dot or a name, and no line runs through a dot",
  (_, data) => {
    const picture = wholeView(data, { view: VIEWS.wide, layout: "force" });
    const [dots, names] = [picture.dots(), picture.names()];
    expect(names).toHaveLength(data.nodes.length);
    expect(apartDots(dots)).toEqual([]);
    expect(onEachOther(names)).toEqual([]);
    expect(onDots(names, dots)).toEqual([]);
    expect(runThrough(picture.lines(), dots)).toEqual([]);
  },
);
