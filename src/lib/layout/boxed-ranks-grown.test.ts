// Boxes that come under a parent which is drawn already, as when a reader opens the rest of a long list: they stand among
// those of before in the order of the data.
import { beforeAll, expect, test } from "vitest";
import { laid, outOfOrder, type Scene } from "../../../test/box-ranks.ts";
import { fetched } from "./loaded.ts";
import { Positions } from "./positions.ts";

beforeAll(() => fetched("hierarchy"));

const VIEWS = { LR: 1140, RL: 1140, TB: 366, BT: 366 };
type Direction = keyof typeof VIEWS;
const graphStyle = { nodeTypes: { term: { box: { maxWidth: 180 } } } };

type Groups = Record<string, readonly string[]>;
const numbered = (group: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${group}${100 + i}`);

/** A middle, its groups, and what is in each */
function scene(groups: Groups, direction: Direction): Scene {
  const under = Object.entries(groups).flatMap(([group, all]) => [
    { id: group, over: "middle" },
    ...all.map((id) => ({ id, over: group })),
  ]);
  const ids = ["middle", ...under.map(({ id }) => id)];
  return {
    data: {
      nodes: ids.map((id) => ({
        ...{ id, type: "term", label: `The name of this box: ${id}` },
      })),
      edges: under.map(({ id, over }) => ({ source: over, target: id })),
    },
    graphStyle,
    options: { direction },
    view: { width: VIEWS[direction], height: 700 },
  };
}

function grown(before: Groups, after: Groups, direction: Direction) {
  const positions = new Positions();
  laid(scene(before, direction), positions);
  const next = scene(after, direction);
  return outOfOrder(laid(next, positions), next.data);
}

const FEW = { first: numbered("a", 2), last: numbered("z", 3) };
const ALL = numbered("p", 30);

test.each(
  (["LR", "RL", "TB", "BT"] as const).flatMap((direction) =>
    [
      ["the first ones were there", ALL.slice(0, 8)],
      [
        "the first ones and one that goes were there",
        [...ALL.slice(0, 8), "more"],
      ],
      ["the last ones were there", ALL.slice(-3)],
      ["some between were there", ALL.filter((_, i) => i % 7 === 3)],
      ["none was there", []],
    ].map(([what, some]) => ({ direction, what, some: some as string[] })),
  ),
)(
  "$direction: all boxes of a group are in the order of the data where $what",
  ({ direction, some }) => {
    const { first, last } = FEW;
    const before = { first, group: some, last };
    expect(grown(before, { first, group: ALL, last }, direction)).toEqual([]);
  },
);
