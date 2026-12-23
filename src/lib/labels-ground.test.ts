// What a pill may cover beyond the first picture, and how the label of an edge is broken: at the writer, on a canvas that
// records (test/label-stage.ts).
import { expect, test } from "vitest";
import { stage, withFonts, type Ink } from "../../test/label-stage.ts";
import type { GraphData } from "./data.ts";
import { labelWayOf } from "./label-way.ts";

withFonts();

const NAME = "Abcdefghijklmnopqrst";

// A node with a long name between lines of others, 4 pixels apart in the whole view, that run up and down on both sides
function between(count: number, isRoot = false) {
  const sides = [-1, 1].flatMap((side) =>
    Array.from({ length: count }, (_, i) => ({
      x: side * (4 + 4 * i),
      ends: [`top ${side * (i + 1)}`, `foot ${side * (i + 1)}`],
    })),
  );
  const data: GraphData = {
    nodes: [
      { id: "a", label: NAME },
      ...sides.flatMap(({ ends }) => ends.map((id) => ({ id, label: "" }))),
    ],
    edges: sides.map(({ ends: [source, target] }) => ({ source, target })),
  };
  const places = new Map([
    ["a", { x: 0, y: 0 }],
    ...sides.flatMap(({ x, ends }) =>
      ends.map((id, i) => [id, { x, y: i === 0 ? 2000 : -2000 }] as const),
    ),
  ]);
  const it = stage(data, places);
  // A layout that says nothing of where names stand, and at most that others hang on the node
  const order = data.nodes.map(({ id }) => id);
  const parents = new Map(isRoot ? [["top 1", "a"]] : []);
  const naming = { order, ranks: new Map(), parents };
  it.it.moved({ arrived: true, naming });
  it.way("pills");
  return it;
}

test("closer up too a pill covers no more than eight lines of others, where a plain name covers any number", () => {
  const it = between(30);
  it.texts();
  // The lines are 12 pixels apart by then: twelve of them or more run through the name wherever it stands
  it.zoomTo(3);
  expect(it.texts()).toEqual([]);
  it.way("plain");
  expect(it.texts()).toEqual([NAME]);
});

test("the name of the root has its pill over more lines, where it has no other place", () => {
  const it = between(30, true);
  expect(it.texts()).toEqual([NAME]);
  expect(it.look().filter(({ does }) => does === "plate")).toMatchObject([
    { isRounded: true },
  ]);
});

function labelOf(label: string): Ink[] {
  const edges = [{ source: "a", target: "b", label }];
  const nodes = ["a", "b"].map((id) => ({ id, label: "" }));
  const places = new Map(nodes.map(({ id }, i) => [id, { x: 500 * i, y: 0 }]));
  const it = stage({ nodes, edges }, places);
  it.hoverEdge(0);
  return it.look().filter(({ does }) => does === "fill");
}

test.each([
  ["part_of", 1],
  ["is associated with the development of", 2],
  ["is_associated_with_the_development_of", 2],
  ["oneverylongwordthathasnoplacewhereitcouldbebroken", 1],
])("the label %j of an edge is on %i lines, all of it", (label, count) => {
  const lines = labelOf(label);
  expect(lines).toHaveLength(count);
  expect(lines.map(({ text }) => text).join(" ")).toHaveLength(
    label.length + (label.includes("_") ? count - 1 : 0),
  );
  const [first, ...more] = lines.map(({ y }) => y);
  more.forEach((y) => expect(y).toBeGreaterThan(first));
});

test("a way of labels that there is not is plain", () => {
  expect(["off", "plain", "pills", "bold", null].map(labelWayOf)).toEqual([
    ...["off", "plain", "pills"],
    ...["plain", "plain"],
  ]);
});
