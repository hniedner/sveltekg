// The radial layout reads which edge types rank: it lays out again when they change, and the layouts that show nothing of
// the edges' types do not.
import { expect, test } from "vitest";
import { knownAs } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { type LayoutName } from "./layout.ts";
import { Positions } from "./positions.ts";
import { graph, spot } from "../../../test/graphs.ts";

const PARTS = ["valve", "septum", "apex", "atrium", "ventricle"];

// A heart that is an organ, by an edge of the type given, and its five parts
const heart = (type: string) =>
  graph(
    `heart organ ${PARTS.join(" ")}`,
    [`heart>organ:${type}`, ...PARTS.map((part) => `heart>${part}:has`)].join(
      " ",
    ),
  );
const ranking: LayoutOptions = { hierarchyTypes: ["isa"] };

// Above the middle is straight over it: else the organ is one of a row, or stands beside the heart as its parts do
function isOrganOnTop(positions: Positions): boolean {
  positions.settle(true);
  const at = spot(positions.follow()!);
  const [organ, middle] = [at("organ"), at("heart")];
  return Math.abs(organ.x - middle.x) < 1 && organ.y > middle.y;
}

test.each<LayoutName | "auto">(["radial", "auto"])(
  "%s: when the types that rank are named, what the middle is of then stands above it",
  (name) => {
    const data = heart("isa");
    const positions = new Positions();
    positions.update(data, name, {});
    // Six rank above the heart: the organ is one in their row
    expect(isOrganOnTop(positions)).toBe(false);
    positions.update(data, name, ranking);
    expect(isOrganOnTop(positions)).toBe(true);
  },
);

// A graph that changes keeps its picture, so the organ need not come to the middle: it goes up as high as what ranks
// above the heart stands
test.each<LayoutName | "auto">(["radial", "auto"])(
  "%s: when an edge of new data gets a type that ranks, what it leads to then goes above the middle",
  (name) => {
    const height = (positions: Positions) => {
      positions.settle(true);
      return spot(positions.follow()!)("organ").y;
    };
    const anew = new Positions();
    anew.update(heart("isa"), name, ranking);
    const positions = new Positions();
    positions.update(heart("near"), name, ranking);
    expect(height(positions)).not.toBeCloseTo(height(anew), 0);
    positions.update(heart("isa"), name, ranking);
    expect(height(positions)).toBeCloseTo(height(anew), 0);
  },
);

test('hierarchy: where two edges change the types 1 and "1" with each other, the one that ranks now decides who is on top', () => {
  const both = (up: unknown, down: unknown) => {
    const { nodes, edges } = graph("a b", "a>b b>a");
    // As unchecked data have it, known as the package knows them
    const types = [up, down].map((type) => knownAs(type) as string);
    return { nodes, edges: edges.map((e, i) => ({ ...e, type: types[i] })) };
  };
  const options: LayoutOptions = {
    direction: "BT",
    hierarchyTypes: [knownAs("1")],
  };
  const positions = new Positions();
  const isBOnTop = () => {
    positions.settle(true);
    const at = spot(positions.follow()!);
    return at("b").y > at("a").y;
  };
  positions.update(both("1", 1), "hierarchy", options);
  expect(isBOnTop()).toBe(true);
  positions.update(both(1, "1"), "hierarchy", options);
  expect(isBOnTop()).toBe(false);
});

test.each<LayoutName>(["force", "concentric", "grid"])(
  "%s: new data that differ in the type of an edge alone move nothing",
  (name) => {
    const positions = new Positions();
    positions.update(heart("near"), name, ranking);
    const before = [...positions.follow()!];
    const run = positions.run;
    const next = positions.update(heart("isa"), name, ranking);
    expect(next.fit).toBe(false);
    expect([...next.positions]).toEqual(before);
    // Nor does a layout that is still being computed start again
    expect(positions.run).toBe(run);
  },
);
