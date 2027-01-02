// What happens to the nodes' places when the data, the layout or its options change.
import { expect, test } from "vitest";
import type { GraphData } from "../data.ts";
import type { LayoutOptions } from "../types.ts";
import { layOut, type LayoutName } from "./layout.ts";
import { Positions } from "./positions.ts";
import { distance, graph, spot } from "../../../test/graphs.ts";

const ids = "a b c d";
const edges = "b>a:is_a c>a:is_a d>c:part_of";
const data = graph(ids, edges);
const more = graph(`${ids} e f`, `${edges} e>a:is_a f>e:part_of`);

// The force layout is computed step by step: here to its end
function update(
  positions: Positions,
  ...what: Parameters<Positions["update"]>
) {
  const arrangement = positions.update(...what);
  while (positions.run) {
    positions.run.step();
    positions.follow();
  }
  return arrangement;
}

function shown(
  first: GraphData,
  name: LayoutName | "auto",
  options: LayoutOptions = {},
) {
  const positions = new Positions();
  const start = update(positions, first, name, options);
  return { positions, start };
}

const full = (
  of: GraphData,
  name: LayoutName | "auto",
  options: LayoutOptions = {},
) => ({ positions: layOut(of, name, options), fit: true });

test.each([
  "force",
  "hierarchy",
  "radial",
  "concentric",
  "grid",
  "auto",
] as const)("%s: the first data is laid out and shown whole", (name) => {
  expect(shown(data, name).start).toEqual(full(data, name));
});

test.each(["grid", "concentric"] as const)(
  "%s: new data with nodes in common keeps the earlier places and the view",
  (name) => {
    const { positions, start } = shown(data, name);
    const next = update(positions, more, name, {});
    expect(next.fit).toBe(false);
    expect(next.positions.size).toBe(6);
    for (const [id, place] of start.positions)
      expect(next.positions.get(id)).toEqual(place);
  },
);

test("another graph is laid out and shown whole", () => {
  const { positions } = shown(data, "grid");
  const other = graph("x y z", "x>y");
  expect(update(positions, other, "grid", {})).toEqual(full(other, "grid"));
});

test.each([
  ["a single node that grows", graph("a"), graph("a b c", "b>a c>a")],
  ["a step to a graph that shares one node", data, graph("a x y", "x>a y>a")],
  ["one node that is left of several", data, graph("c")],
])("%s is another graph: one node is no arrangement to keep", (_, was, is) => {
  const { positions } = shown(was, "force");
  expect(update(positions, is, "force", {})).toEqual(full(is, "force"));
});

test("the same single node in another array stays, and so does the view", () => {
  const { positions, start } = shown(graph("a"), "grid");
  expect(update(positions, graph("a"), "grid", {})).toEqual({
    ...start,
    fit: false,
  });
});

test("another layout name lays out again", () => {
  const { positions } = shown(data, "grid");
  expect(update(positions, data, "radial", {})).toEqual(full(data, "radial"));
});

test.each<[LayoutName | "auto", string, LayoutOptions, LayoutOptions]>([
  ["hierarchy", "direction", {}, { direction: "LR" }],
  ["hierarchy", "hierarchyTypes", {}, { hierarchyTypes: ["is_a"] }],
  ["radial", "center", { center: ["a"] }, { center: ["d"] }],
  ["radial", "hierarchyTypes", {}, { hierarchyTypes: ["is_a"] }],
  ["auto", "hierarchyTypes", {}, { hierarchyTypes: ["is_a"] }],
  [
    "auto",
    "direction of its hierarchy",
    { hierarchyTypes: ["is_a"] },
    { hierarchyTypes: ["is_a"], direction: "TB" },
  ],
])("%s: another %s lays out again", (name, _, options, changed) => {
  const { positions } = shown(data, name, options);
  expect(update(positions, data, name, changed)).toEqual(
    full(data, name, changed),
  );
});

const unread: LayoutOptions = {
  direction: "LR",
  hierarchyTypes: ["is_a"],
  center: ["d"],
};

// Neither a tree nor a star
const circle = graph("a b c d", "b>a c>b d>c a>d");

test.each<[LayoutName | "auto", LayoutOptions, GraphData?]>([
  ["force", unread],
  ["grid", unread],
  ["concentric", unread],
  ["radial", { direction: "LR" }],
  ["hierarchy", { center: ["d"] }],
  // Of data with a circle and no hierarchy edges auto is force
  ["auto", { direction: "LR", center: ["d"] }, circle],
])(
  "%s: options it does not read change nothing",
  (name, changed, of = data) => {
    const { positions, start } = shown(of, name);
    expect(update(positions, of, name, changed)).toEqual({
      ...start,
      fit: false,
    });
  },
);

test.each(["hierarchy", "radial", "auto"] as const)(
  "%s: equal options in another object change nothing",
  (name) => {
    const options = (): LayoutOptions => ({
      direction: "TB",
      hierarchyTypes: ["is_a"],
      center: ["d"],
    });
    const { positions, start } = shown(data, name, options());
    expect(update(positions, data, name, options())).toEqual({
      ...start,
      fit: false,
    });
  },
);

test("auto stays the force layout when an expansion makes most edges rank, until it is laid out anew", () => {
  const options = { hierarchyTypes: ["is_a"] };
  const flat = graph("a b c d", "b>a c>b d>c a>d");
  const { positions, start } = shown(flat, "auto", options);
  const expanded = graph(
    "a b c d e f g h i",
    "b>a c>b d>c a>d e>d:is_a f>e:is_a g>f:is_a h>g:is_a i>h:is_a",
  );
  const before = new Map(start.positions);
  const next = update(positions, expanded, "auto", options);
  expect(next.fit).toBe(false);
  // The force layout settles them again, from where they stood
  const edge = distance(spot(before)("a"), spot(before)("b"));
  for (const [id, place] of before)
    expect(distance(spot(next.positions)(id), place)).toBeLessThan(edge);
  // Force is still active, which reads no direction
  expect(
    update(positions, expanded, "auto", { ...options, direction: "TB" }),
  ).toEqual({ positions: next.positions, fit: false });
  positions.forget();
  const turned = { ...options, direction: "TB" as const };
  expect(update(positions, expanded, "auto", turned)).toEqual(
    full(expanded, "hierarchy", turned),
  );
});

test("once forgotten, what is shown is laid out as if it were new", () => {
  const { positions } = shown(data, "grid");
  update(positions, more, "grid", {});
  positions.forget();
  expect(update(positions, more, "grid", {})).toEqual(full(more, "grid"));
});

test("a graph that grows step by step keeps its scale", () => {
  const { positions } = shown(graph("n0 n1", "n1>n0"), "force");
  let ids = "n0 n1";
  let links = "n1>n0";
  update(positions, graph(ids, links), "force", {});
  const lengths: number[] = [];
  for (let step = 2; step < 40; step += 1) {
    ids += ` n${step}`;
    links += ` n${step}>n${step - 1}`;
    const at = spot(
      update(positions, graph(ids, links), "force", {}).positions,
    );
    lengths.push(distance(at(`n${step}`), at(`n${step - 1}`)));
  }
  expect(Math.min(...lengths)).toBeGreaterThan(Math.max(...lengths) / 5);
});

// A hub with a hundred children, one of which gets a child
const siblings = Array.from({ length: 100 }, (_, i) => `n${i}`);
const family = `hub ${siblings.join(" ")}`;
const spokes = siblings.map((id) => `${id}>hub`).join(" ");

function grandchild(name: LayoutName) {
  const { positions } = shown(graph(family, spokes), name);
  const data = graph(`${family} new`, `${spokes} new>n50`);
  const at = spot(update(positions, data, name, {}).positions);
  const byNearness = [...siblings, "hub"].sort(
    (a, b) => distance(at(a), at("new")) - distance(at(b), at("new")),
  );
  return { at, byNearness, positions };
}

test.each(["concentric", "grid"] as const)(
  "%s: a child added below one of a hundred siblings stands nearest to its parent",
  (name) => {
    expect(grandchild(name).byNearness[0]).toBe("n50");
  },
);

test("hierarchy: a child added below one of a hundred siblings hangs on it, and stands beyond it and beyond them all", () => {
  const { at, positions } = grandchild("hierarchy");
  expect(positions.drawn!.parents!.get("new")).toBe("n50");
  // Bottom to top or, as here, right to left: a child is further from the root
  const far = (id: string) => Math.abs(at(id).x - at("hub").x);
  for (const id of siblings) expect(far("new")).toBeGreaterThan(far(id));
});

// The siblings crowd around the hub, and the run that settles the new child moves them all a little
test("force: a child added below one of a hundred siblings stands by its parent", () => {
  const { at, byNearness } = grandchild("force");
  expect(byNearness.slice(0, 5)).toContain("n50");
  expect(distance(at("new"), at("n50"))).toBeLessThan(
    distance(at("hub"), at("n50")) / 2,
  );
});

const dragged = { x: 1234, y: -567 };

test("a moved node has its new place, and keeps it while the data change", () => {
  const { positions, start } = shown(data, "grid");
  positions.move("a", dragged);
  const same = update(positions, data, "grid", {});
  expect(same.fit).toBe(false);
  expect(same.positions.get("a")).toEqual(dragged);
  expect(same.positions.get("b")).toEqual(start.positions.get("b"));
  const next = update(positions, more, "grid", {});
  expect(next.fit).toBe(false);
  expect(next.positions.get("a")).toEqual(dragged);
});

test.each([
  ["a forgotten arrangement", "grid", true],
  ["another layout", "concentric", false],
] as const)("%s puts a moved node back", (_, name, forget) => {
  const { positions } = shown(data, "grid");
  positions.move("a", dragged);
  if (forget) positions.forget();
  expect(update(positions, data, name, {})).toEqual(full(data, name));
});

test("a move of an id without a place is ignored, also when its node comes later", () => {
  const { positions } = shown(data, "grid");
  positions.move("e", dragged);
  const untouched = shown(data, "grid").positions;
  expect(update(positions, data, "grid", {}).positions.has("e")).toBe(false);
  expect(update(positions, more, "grid", {})).toEqual(
    update(untouched, more, "grid", {}),
  );
});

test("a force layout that is not at its end starts again when the graph changes, but not for the same nodes and edges in new objects", () => {
  const positions = new Positions();
  const { positions: places } = positions.update(data, "force", {});
  const { run } = positions;
  run?.step();
  positions.follow();
  expect([...places]).not.toEqual([
    ...new Positions().update(data, "force", {}).positions,
  ]);
  expect(positions.update(graph(ids, edges), "force", {})).toEqual({
    positions: places,
    fit: false,
  });
  expect(positions.run).toBe(run);
  expect(positions.update(more, "force", {}).fit).toBe(true);
  expect(positions.run).not.toBe(run);
  expect(update(positions, more, "force", {}).positions).toEqual(
    layOut(more, "force", {}),
  );
});

test("another layout ends a run", () => {
  const positions = new Positions();
  positions.update(data, "force", {});
  expect(positions.update(data, "grid", {})).toEqual(full(data, "grid"));
  expect(positions.run).toBeUndefined();
});

test("a node that is moved during a run is there at the end", () => {
  const positions = new Positions();
  positions.update(data, "force", {});
  positions.run?.step();
  positions.follow();
  positions.move("a", dragged);
  expect(update(positions, data, "force", {}).positions.get("a")).toEqual(
    dragged,
  );
});
