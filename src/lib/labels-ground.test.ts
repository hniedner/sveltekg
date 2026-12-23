// What a pill may cover beyond the first picture, and how the label of an edge is broken: at the writer, on a canvas that
// records (test/label-stage.ts).
import { expect, test, vi } from "vitest";
import { stage, withFonts, type Ink } from "../../test/label-stage.ts";
import { SHAPES, VIEWS } from "../../test/made-up.ts";
import { placesOf } from "../../test/whole-view.ts";
import type { GraphData } from "./data.ts";
import { labelWayOf } from "./label-way.ts";
import type { Place } from "./layout/place.ts";
import { Chooser } from "./names/chooser.ts";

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

test("a hub that is not marked has its pill over any number of its own lines", () => {
  const COUNT = 100;
  const around = Array.from({ length: COUNT }, (_, i) => {
    const turn = (2 * Math.PI * i) / COUNT;
    return { id: `leaf ${i}`, at: { x: Math.cos(turn), y: Math.sin(turn) } };
  });
  // So many that the hub is not joined to half of them
  const others = Array.from({ length: 2 * COUNT }, (_, i) => `other ${i}`);
  const data: GraphData = {
    nodes: [
      { id: "hub", label: NAME },
      ...[...around.map(({ id }) => id), ...others].map((id) => ({
        id,
        label: "",
      })),
    ],
    edges: around.map(({ id }) => ({ source: "hub", target: id })),
  };
  const places = new Map<string, Place>([
    ["hub", { x: 0, y: 0 }],
    ...around.map(
      ({ id, at }) => [id, { x: 400 * at.x, y: 400 * at.y }] as const,
    ),
    ...others.map((id, i) => [id, { x: 25 * i - 2500, y: -900 }] as const),
  ]);
  const it = stage(data, places);
  const order = data.nodes.map(({ id }) => id);
  it.it.moved({
    ...{ arrived: true },
    naming: { order, ranks: new Map(), parents: new Map() },
  });
  it.way("pills");
  expect(it.texts()).toEqual([NAME]);
  // Also somewhat further out
  it.zoomTo(0.75);
  expect(it.texts()).toEqual([NAME]);
});

// A made-up graph of which one node is singled out at a time, in the middle of the view
function singled() {
  // With three edges to a node many names have no free ground, or not at first
  const data = SHAPES.dense(99);
  const places = placesOf(data, { view: VIEWS.wide }).follow()!;
  const it = stage(data, places);
  const order = data.nodes.map(({ id }) => id);
  const naming = { order, ranks: new Map(), parents: new Map() };
  it.it.moved({ arrived: true, naming });
  const center = (id: string) => {
    const { x, y } = it.spot(id);
    it.pan(400 - x, 800 - y);
  };
  // At which side of its node its ground is: what is singled out is written last
  const side = (id: string) => {
    const ground = it.look().filter(({ does }) => does === "plate");
    const { x, y, width } = ground[ground.length - 1];
    const at = it.spot(id);
    return [
      Math.sign(Math.round((x + width / 2 - at.x) / 20)),
      Math.sign(Math.round((y - at.y) / 8)),
    ].join(" ");
  };
  return { ...it, ids: order, center, side };
}
const ZOOMS = [1, 1.2, 1.5, 2, 2.6, 3.4, 4.5, 6, 3, 1.4, 1];

test.each(["off", "plain", "pills"])(
  "with labels %s a selected name stays at its side while the view comes closer and goes back",
  (way) => {
    const it = singled();
    it.way(way);
    const changed = it.ids.filter((id) => {
      it.mark(id, "selected");
      const sides = ZOOMS.map((zoom) => {
        it.zoomTo(zoom);
        it.center(id);
        return it.side(id);
      });
      it.mark(id);
      it.look();
      return new Set(sides).size > 1;
    });
    expect(changed).toEqual([]);
  },
);

test("for a name that is singled out free ground is looked for once, and not at all for a node out of view", () => {
  const it = singled();
  it.look();
  const search = vi.spyOn(Chooser.prototype, "freeFor");
  it.ids.forEach((id) => it.mark(id, "selected"));
  for (let i = 0; i < 30; i += 1) {
    it.pan(3, 2);
    it.look();
  }
  expect(search.mock.calls.length).toBeGreaterThan(10);
  expect(search.mock.calls.length).toBeLessThanOrEqual(99);
  // Once it was not singled out for a while it is looked for again
  search.mockClear();
  it.ids.forEach((id) => it.mark(id));
  it.look();
  it.pan(5000, 0);
  it.ids.forEach((id) => it.mark(id, "selected"));
  it.look();
  expect(search).not.toHaveBeenCalled();
  search.mockRestore();
});

test("with labels off free ground is as large as the name is written, though names at rest would be smaller there", () => {
  // So many nodes that letters are smaller in the whole view. At the right there is room for such a name only
  const far = Array.from({ length: 60 }, (_, i) => `far ${i}`);
  const ids = ["a", "beside", ...far];
  const data = {
    nodes: ids.map((id) => ({ id, label: id === "a" ? NAME : "" })),
    edges: [],
  };
  const places = new Map<string, Place>([
    ["a", { x: 300, y: 0 }],
    ["beside", { x: 475, y: 0 }],
    ...far.map((id, i) => [id, { x: 10 * i, y: -700 }] as const),
  ]);
  const it = stage(data, places);
  const naming = { order: ids, ranks: new Map(), parents: new Map() };
  it.it.moved({ arrived: true, naming });
  it.way("off");
  it.mark("a", "isHovered");
  const [plate] = it.look().filter(({ does }) => does === "plate");
  expect(plate.width).toBeGreaterThan(160);
  const dot = it.spot("beside").x;
  expect(plate.x < dot + 10 && plate.x + plate.width > dot - 10).toBe(false);
});

test("a node that was selected out of view has its name on free ground once it comes into view", () => {
  // Of two on one place, so that it has no name at rest whose place it could take
  const ids = ["first", "a", "beside"];
  const nodes = ids.map((id) => ({ id, label: id === "beside" ? "" : NAME }));
  const places = new Map([
    ["first", { x: 0, y: 0 }],
    ["a", { x: 0, y: 0 }],
    ["beside", { x: 32, y: 0 }],
  ]);
  const it = stage({ nodes, edges: [] }, places);
  const naming = { order: ids, ranks: new Map(), parents: new Map() };
  it.it.moved({ arrived: true, naming });
  it.way("off");
  it.pan(-300, 0);
  it.mark("a", "selected");
  it.look();
  it.pan(600, 0);
  const [plate] = it.look().filter(({ does }) => does === "plate");
  const dot = it.spot("beside").x;
  expect(plate.x < dot + 10 && plate.x + plate.width > dot - 10).toBe(false);
});

test("with labels off a spotlit node has all of its name where that has free ground, though at rest it would be cut", () => {
  // The names of the rows over and under it leave it one line, which is too short
  const nodes = ["over", "a", "under"].map((id) => ({
    id,
    label: `The name of ${id} is longer than its room in the column`,
  }));
  const places = new Map(
    nodes.map(({ id }, i) => [id, { x: 0, y: -18 * i }] as const),
  );
  const it = stage({ nodes, edges: [] }, places);
  expect(it.texts().join(" ")).toContain("…");
  it.way("off");
  it.mark("a", "spotlit");
  expect(it.texts().join(" ")).toBe(nodes[1].label);
});

test("a node that shares its place with another has its name on free ground too when it is singled out", () => {
  const nodes = ["one", "two", "beside"].map((id) => ({
    id,
    label: id === "beside" ? "" : `Label ${id}`,
  }));
  const places = new Map([
    ["one", { x: 0, y: 0 }],
    ["two", { x: 0, y: 0 }],
    ["beside", { x: 32, y: 0 }],
  ]);
  const it = stage({ nodes, edges: [] }, places);
  const order = nodes.map(({ id }) => id);
  const naming = { order, ranks: new Map(), parents: new Map() };
  it.it.moved({ arrived: true, naming });
  it.way("off");
  it.mark("two", "isHovered");
  const [plate] = it.look().filter(({ does }) => does === "plate");
  const dot = it.spot("beside");
  expect(plate.x < dot.x + 10 && plate.x + plate.width > dot.x - 10).toBe(
    false,
  );
});

// The label of an edge between two nodes, in a view of 800 by 1600 in which these are
function tagOf(label: string, from: number, to: number) {
  const nodes = ["a", "b"].map((id) => ({ id, label: "" }));
  const edges = [{ source: "a", target: "b", label }];
  const places = new Map([
    ["a", { x: from, y: 0 }],
    ["b", { x: to, y: 0 }],
  ]);
  const it = stage({ nodes, edges }, places);
  // The view begins 100 pixels to the left of 0
  it.hoverEdge(0);
  return it.look().filter(({ does }) => does === "plate");
}

test.each<[string, number, number]>([
  ["whose middle is out of view", -100, 4000],
  ["whose ends are both far out of view", -40_000, 9000],
  ["whose line is only seen at its very end", 680, 4000],
])("the label of an edge %s is in view, all of it", (_, from, to) => {
  const [{ x, width }] = tagOf("part of", from, to);
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(800);
});

test("the label of an edge that is wider than the view and has no break is cut", () => {
  const [{ x, width }] = tagOf("x".repeat(300), 0, 600);
  expect(x).toBeGreaterThanOrEqual(0);
  expect(x + width).toBeLessThanOrEqual(800);
});

test("the label of an edge that is of blanks only has no ground", () => {
  expect(tagOf("   ", 0, 600)).toEqual([]);
});
