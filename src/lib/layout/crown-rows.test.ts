// The rows above the middle of the radial layout in two columns: they stand between the lines to the columns.
import { expect, test } from "vitest";
import { wholeView } from "../../../test/whole-view.ts";
import { apartDots, runThrough } from "../../../test/picture-checks.ts";
import { VIEWS, type ViewName } from "../../../test/made-up.ts";
import type { GraphData } from "../data.ts";

interface Shape {
  /** Over the middle, and over the first of those */
  readonly parents: number;
  readonly grand?: number;
  readonly neighbours: number;
  /** How long the names are */
  readonly words: number;
}

function dataOf({ parents, grand = 0, neighbours, words }: Shape): GraphData {
  const ids = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => prefix + i);
  const [over, far, round] = [
    ids("p", parents),
    ids("g", grand),
    ids("k", neighbours),
  ];
  const edge = (source: string, target: string) => ({
    ...{ source, target, type: "is_a" },
  });
  return {
    nodes: ["m", ...over, ...far, ...round].map((id) => ({
      ...{ id, label: "name ".repeat(words) + id },
    })),
    edges: [
      ...over.map((id) => edge("m", id)),
      ...far.map((id, i) => edge(over[i % parents], id)),
      ...round.map((id) => edge(id, "m")),
    ],
  };
}

const drawn = (shape: Shape, view: ViewName) =>
  wholeView(dataOf(shape), {
    view: VIEWS[view],
    layout: "radial",
    options: { center: ["m"], hierarchyTypes: ["is_a"] },
  });

const SHAPES: [number, number, number, number, ViewName][] = [
  [3, 0, 4, 4, "middle"],
  [3, 0, 12, 4, "middle"],
  [3, 0, 50, 4, "middle"],
  [4, 0, 30, 4, "wide"],
  [4, 0, 70, 4, "middle"],
  [7, 0, 4, 4, "middle"],
  [7, 3, 50, 2, "middle"],
  [7, 3, 70, 2, "middle"],
  [9, 0, 4, 4, "middle"],
  [9, 0, 12, 4, "wide"],
  [9, 0, 70, 1, "wide"],
  [12, 0, 12, 4, "middle"],
  [12, 3, 12, 2, "middle"],
  [12, 0, 50, 1, "middle"],
  [16, 0, 12, 4, "middle"],
  [20, 0, 4, 4, "middle"],
  [20, 0, 12, 4, "wide"],
];

test.each(SHAPES)(
  "%i over the middle, %i over them, %i neighbours, names of %i words, %s view: no dot on a dot",
  (parents, grand, neighbours, words, view) => {
    const picture = drawn({ parents, grand, neighbours, words }, view);
    expect(apartDots(picture.dots())).toEqual([]);
  },
);

// No promise of the radial layout, but most pictures are to be clear of it
test("of these pictures at most half have a line through a dot", () => {
  const through = SHAPES.filter(([parents, grand, neighbours, words, view]) => {
    const picture = drawn({ parents, grand, neighbours, words }, view);
    return runThrough(picture.lines(), picture.dots()).length > 0;
  });
  expect(through.length).toBeLessThanOrEqual(SHAPES.length / 2);
});

test.each<[number, number, ViewName]>([
  [4, 1, "wide"],
  [4, 4, "middle"],
  [12, 4, "wide"],
])(
  "with %i neighbours, names of %i words, %s view: two over the middle stand centred over it",
  (neighbours, words, view) => {
    const dots = drawn({ parents: 2, neighbours, words }, view).dots();
    const [m, a, b] = ["m", "p0", "p1"].map((id) =>
      dots.find((dot) => dot.id === id)!,
    );
    expect(a.y).toBeLessThan(m.y);
    expect((a.x + b.x) / 2).toBeCloseTo(m.x, 0);
  },
);
