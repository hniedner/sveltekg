// The polishing of a small force graph moves a node to where it does less harm, and leaves one that does none.
import { expect, test } from "vitest";
import { dice } from "./links.ts";
import type { Place } from "./place.ts";
import { Polish } from "./polish.ts";
import { crosses } from "./boxes.ts";

const RADIUS = 8;
const SEEDS = [1, 2, 3, 4, 5];

interface Scene {
  readonly at: readonly (readonly [number, number])[];
  readonly edges?: readonly (readonly [number, number])[];
  readonly long?: number;
  readonly moved: readonly number[];
}

function polished({ at, edges = [], long = 0, moved }: Scene, seed: number) {
  const places: Place[] = at.map(([x, y]) => ({ x, y }));
  const names = places.map(() => 0);
  const polish = new Polish(
    { at: places, radius: RADIUS, names, edges, long },
    dice(seed),
  );
  for (let round = 0; round < 12; round += 1)
    moved.forEach((node) => polish.improve(node, round));
  return places;
}

const apart = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y);

// How far a place is from the line between two others
function off(p: Place, a: Place, b: Place): number {
  const [x, y] = [b.x - a.x, b.y - a.y];
  const share = ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y);
  const at = Math.max(0, Math.min(1, share));
  return apart(p, { x: a.x + at * x, y: a.y + at * y });
}

const CASES: Record<string, [Scene, (at: Place[]) => boolean]> = {
  "a node on another is moved off it": [
    {
      at: [
        [0, 0],
        [2, 0],
      ],
      moved: [1],
    },
    ([a, b]) => apart(a, b) > 2 * RADIUS,
  ],
  "a node on the line between two others is moved off it": [
    {
      at: [
        [-300, 0],
        [300, 0],
        [0, 1],
      ],
      edges: [[0, 1]],
      moved: [2],
    },
    ([a, b, c]) => off(c, a, b) > RADIUS,
  ],
  "a line through a node is taken round it": [
    {
      at: [
        [-200, 0],
        [200, 1],
        [0, 0],
      ],
      edges: [[0, 1]],
      moved: [1],
    },
    ([a, b, c]) => off(c, a, b) > RADIUS,
  ],
  "lines that cross are uncrossed": [
    {
      at: [
        [-60, 60],
        [60, -60],
        [-60, -60],
        [60, 60],
      ],
      edges: [
        [0, 1],
        [2, 3],
      ],
      // As long as their ends are apart side by side
      long: 120,
      moved: [0, 1, 2, 3],
    },
    ([a, b, c, d]) => !crosses(a, b, c, d),
  ],
  "without a best length an edge gets shorter": [
    {
      at: [
        [0, 0],
        [300, 0],
      ],
      edges: [[0, 1]],
      moved: [1],
    },
    ([a, b]) => apart(a, b) < 60,
  ],
  "with a best length a longer edge comes near it": [
    {
      at: [
        [0, 0],
        [400, 0],
      ],
      edges: [[0, 1]],
      long: 150,
      moved: [1],
    },
    ([a, b]) => Math.abs(apart(a, b) - 150) < 20,
  ],
  "with a best length a shorter edge comes near it": [
    {
      at: [
        [0, 0],
        [30, 0],
      ],
      edges: [[0, 1]],
      long: 150,
      moved: [1],
    },
    ([a, b]) => Math.abs(apart(a, b) - 150) < 20,
  ],
  "with a best length nodes that no edge joins do not stand close": [
    {
      at: [
        [0, 0],
        [40, 0],
      ],
      long: 200,
      moved: [1],
    },
    ([a, b]) => apart(a, b) >= 60,
  ],
};

test.each(Object.keys(CASES))("%s", (name) => {
  const [scene, isRight] = CASES[name];
  const wrong = SEEDS.filter((seed) => !isRight(polished(scene, seed)));
  expect(wrong).toEqual([]);
});

test.each<[string, Scene]>([
  ["alone", { at: [[0, 0]], moved: [0] }],
  [
    "clear of another, however many lines end at it",
    {
      at: [
        [0, 0],
        [50, 0],
        [0, 50],
      ],
      edges: [
        [0, 1],
        [0, 2],
      ],
      long: 50,
      moved: [0],
    },
  ],
  [
    "far from the others, where no best length is known",
    {
      at: [
        [0, 0],
        [40, 0],
      ],
      moved: [1],
    },
  ],
])("a node %s stays where it is", (_, scene) => {
  expect(polished(scene, 1)).toEqual(scene.at.map(([x, y]) => ({ x, y })));
});
