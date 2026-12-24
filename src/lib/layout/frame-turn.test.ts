// Which way up a force graph is seen: its forces say how near the nodes are to each other, not which way is up.
import { expect, test } from "vitest";
import type { Place } from "./place.ts";
import {
  asSeen,
  lying,
  radians,
  seenIn,
  type Lying,
} from "../../../test/made-places.ts";

type Step = readonly [degrees: number, length: number];

// A path: each node so far from the one before it, in this direction, and led to by it
function path(steps: readonly Step[], from: Place = { x: 0, y: 0 }): Lying {
  const places = [from];
  for (const [degrees, length] of steps) {
    const { x, y } = places[places.length - 1];
    places.push({
      x: x + length * Math.cos(radians(degrees)),
      y: y + length * Math.sin(radians(degrees)),
    });
  }
  return lying(
    places,
    steps.map((_, i) => [i, i + 1]),
  );
}

// Twelve steps that all lead about one way
const towards = (degrees: number): Step[] =>
  Array.from({ length: 12 }, (_, i) => [degrees + (i % 2 ? 25 : -25), 80]);

// How many edges lead upwards where the graph is seen
function upwards(graph: Lying): number {
  const { at } = asSeen(graph);
  return graph.data.edges.filter(
    ({ source, target }) => at.get(target)!.y > at.get(source)!.y,
  ).length;
}

test.each<[string, Lying]>([
  ["to the right", path(towards(0))],
  ["to the upper right", path(towards(45))],
  ["to the upper left", path(towards(135))],
  ["to the left", path(towards(180))],
  ["downwards", path(towards(270))],
  ["to the right, far from 0", path(towards(0), { x: 9000, y: -7000 })],
])("where the edges lead %s, they are seen to lead upwards", (_, graph) => {
  expect(upwards(graph)).toBe(12);
});

test("each edge counts the same for the way up, however long it is", () => {
  const short: Step[] = Array.from({ length: 9 }, () => [150, 40]);
  expect(upwards(path([...short, [20, 2000]]))).toBeGreaterThanOrEqual(9);
});

// A slightly wavy row, turned by so much; its edges lead along it one way and the other by turns
function row(degrees: number, count: number, edges = true): Lying {
  const [cos, sin] = [Math.cos(radians(degrees)), Math.sin(radians(degrees))];
  const places = Array.from({ length: count }, (_, i) => {
    const [along, across] = [60 * i, 15 * (i % 3)];
    return { x: cos * along - sin * across, y: sin * along + cos * across };
  });
  const links = places
    .slice(1)
    .map((_, i): [number, number] => (i % 2 ? [i + 1, i] : [i, i + 1]));
  return lying(places, edges ? links : []);
}

test.each<[string, Lying]>([
  ...[0, 30, 60, 90, 120, 150].map((turn): [string, Lying] => [
    `turned by ${turn} degrees, with edges both ways`,
    row(turn, 12),
  ]),
  ["without edges", row(0, 12, false)],
  ["without edges, upright", row(90, 12, false)],
  // Thirteen edges one way and twelve the other
  ["where the edges lead each way about as often", row(0, 26)],
])(
  "a long graph in which no way leads, %s, is seen to lie the broad way in a broad view",
  (_, graph) => {
    const { wide, high } = asSeen(graph);
    expect(wide).toBeGreaterThan(1.15 * high);
  },
);

test.each([
  ["a tall view", seenIn(500, 900)],
  ["a very narrow view", seenIn(200, 900)],
])("a long graph in which no way leads stands upright in %s", (_, seen) => {
  for (const turn of [0, 30, 90, 150]) {
    const { wide, high } = asSeen(row(turn, 12), seen);
    expect(wide, `turned by ${turn}`).toBeLessThan(0.7 * high);
  }
});
