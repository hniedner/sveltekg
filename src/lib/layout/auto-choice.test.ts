// Which layout `auto` stands for where no node is a hub: ranks for what ranks or is nearly a tree, forces for the rest.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { automatic } from "./auto.ts";

// A chain of nine: a tree, and no hub in it
const IDS = "a b c d e f g h i";
const CHAIN = "a>b b>c c>d d>e e>f f>g g>h h>i";

test.each([
  ["a tree", "hierarchy", IDS, CHAIN],
  [
    "a tree with an edge twice and one from a node to itself",
    "hierarchy",
    IDS,
    `${CHAIN} a>b c>c e>e g>g`,
  ],
  ["a tree with one edge more", "hierarchy", IDS, `${CHAIN} a>c`],
  [
    "a quarter more edges than a tree of nine has",
    "hierarchy",
    IDS,
    `${CHAIN} a>c b>d`,
  ],
  ["one edge more than that", "force", IDS, `${CHAIN} a>c b>d c>e`],
  [
    "much more edges than nodes, without a circle",
    "force",
    IDS,
    `${CHAIN} a>c b>d c>e d>f e>g`,
  ],
  ["a circle", "force", IDS, "a>b b>c c>a d>e e>f"],
  ["a circle below a root", "force", IDS, "a>b b>c c>d d>b e>f"],
  ["a circle beside a tree", "force", IDS, `${CHAIN.slice(0, 15)} g>h h>i i>g`],
  ["no edges", "force", IDS, ""],
  ["only edges from a node to itself", "force", IDS, "a>a b>b"],
  ["one node", "force", "a", ""],
])("%s: %s", (_, layout, ids, edges) => {
  expect(automatic(graph(ids, edges), {})).toBe(layout);
});

// Two circles, so that only the types can make it a hierarchy
const circles = (ranking: number) => {
  const edges = "a>b b>c c>a d>e e>f f>d".split(" ");
  const typed = edges.map((e, i) => `${e}:${i < ranking ? "is_a" : "uses"}`);
  return graph("a b c d e f", typed.join(" "));
};

test.each([
  [3, "force"],
  [4, "hierarchy"],
])(
  "with %i of 6 edges of a type that ranks, a graph with circles is shown by %s",
  (ranking, layout) => {
    expect(automatic(circles(ranking), { hierarchyTypes: ["is_a"] })).toBe(
      layout,
    );
  },
);
