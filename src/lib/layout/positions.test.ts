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

function shown(
  first: GraphData,
  name: LayoutName | "auto",
  options: LayoutOptions = {},
) {
  const positions = new Positions();
  const start = positions.update(first, name, options);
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

test("new data with nodes in common keeps the earlier places and the view", () => {
  const { positions, start } = shown(data, "grid");
  const next = positions.update(more, "grid", {});
  expect(next.fit).toBe(false);
  expect(next.positions.size).toBe(6);
  for (const [id, place] of start.positions)
    expect(next.positions.get(id)).toEqual(place);
});

test("another graph is laid out and shown whole", () => {
  const { positions } = shown(data, "grid");
  const other = graph("x y z", "x>y");
  expect(positions.update(other, "grid", {})).toEqual(full(other, "grid"));
});

test.each([
  ["a single node that grows", graph("a"), graph("a b c", "b>a c>a")],
  ["a step to a graph that shares one node", data, graph("a x y", "x>a y>a")],
])("%s is another graph: one node is no arrangement to keep", (_, was, is) => {
  const { positions } = shown(was, "force");
  expect(positions.update(is, "force", {})).toEqual(full(is, "force"));
});

test("the same single node in another array stays, and so does the view", () => {
  const { positions, start } = shown(graph("a"), "grid");
  expect(positions.update(graph("a"), "grid", {})).toEqual({
    ...start,
    fit: false,
  });
});

test("another layout name lays out again", () => {
  const { positions } = shown(data, "grid");
  expect(positions.update(data, "radial", {})).toEqual(full(data, "radial"));
});

test.each<[LayoutName | "auto", string, LayoutOptions, LayoutOptions]>([
  ["hierarchy", "direction", {}, { direction: "LR" }],
  ["hierarchy", "hierarchyTypes", {}, { hierarchyTypes: ["is_a"] }],
  ["radial", "center", { center: ["a"] }, { center: ["d"] }],
  ["auto", "hierarchyTypes", {}, { hierarchyTypes: ["is_a"] }],
  [
    "auto",
    "direction of its hierarchy",
    { hierarchyTypes: ["is_a"] },
    { hierarchyTypes: ["is_a"], direction: "TB" },
  ],
])("%s: another %s lays out again", (name, _, options, changed) => {
  const { positions } = shown(data, name, options);
  expect(positions.update(data, name, changed)).toEqual(
    full(data, name, changed),
  );
});

const unread: LayoutOptions = {
  direction: "LR",
  hierarchyTypes: ["is_a"],
  center: ["d"],
};

test.each<[LayoutName | "auto", LayoutOptions]>([
  ["force", unread],
  ["grid", unread],
  ["concentric", unread],
  ["radial", { direction: "LR", hierarchyTypes: ["is_a"] }],
  ["hierarchy", { center: ["d"] }],
  // Without hierarchy edges auto is force
  ["auto", { direction: "LR", center: ["d"] }],
])("%s: options it does not read change nothing", (name, changed) => {
  const { positions, start } = shown(data, name);
  expect(positions.update(data, name, changed)).toEqual({
    ...start,
    fit: false,
  });
});

test.each(["hierarchy", "radial", "auto"] as const)(
  "%s: equal options in another object change nothing",
  (name) => {
    const options = (): LayoutOptions => ({
      direction: "TB",
      hierarchyTypes: ["is_a"],
      center: ["d"],
    });
    const { positions, start } = shown(data, name, options());
    expect(positions.update(data, name, options())).toEqual({
      ...start,
      fit: false,
    });
  },
);

test("auto stays the force layout when an expansion brings the first hierarchy edge, until it is laid out anew", () => {
  const options = { hierarchyTypes: ["is_a"] };
  const flat = graph("a b c", "b>a c>a");
  const { positions, start } = shown(flat, "auto", options);
  const expanded = graph("a b c d", "b>a c>a d>a:is_a");
  const next = positions.update(expanded, "auto", options);
  expect(next.fit).toBe(false);
  for (const [id, place] of start.positions)
    expect(next.positions.get(id)).toEqual(place);
  // Force is still active, which reads no direction
  expect(
    positions.update(expanded, "auto", { ...options, direction: "TB" }),
  ).toEqual({ positions: next.positions, fit: false });
  positions.forget();
  const turned = { ...options, direction: "TB" as const };
  expect(positions.update(expanded, "auto", turned)).toEqual(
    full(expanded, "hierarchy", turned),
  );
});

test("once forgotten, what is shown is laid out as if it were new", () => {
  const { positions } = shown(data, "grid");
  positions.update(more, "grid", {});
  positions.forget();
  expect(positions.update(more, "grid", {})).toEqual(full(more, "grid"));
});

test("a graph that grows step by step keeps its scale", () => {
  const { positions } = shown(graph("n0 n1", "n1>n0"), "force");
  let ids = "n0 n1";
  let links = "n1>n0";
  positions.update(graph(ids, links), "force", {});
  const lengths: number[] = [];
  for (let step = 2; step < 40; step += 1) {
    ids += ` n${step}`;
    links += ` n${step}>n${step - 1}`;
    const at = spot(positions.update(graph(ids, links), "force", {}).positions);
    lengths.push(distance(at(`n${step}`), at(`n${step - 1}`)));
  }
  expect(Math.min(...lengths)).toBeGreaterThan(Math.max(...lengths) / 5);
});

test.each(["hierarchy", "force", "radial"] as const)(
  "%s: a child added below one of a hundred siblings stands nearest to its parent",
  (name) => {
    const siblings = Array.from({ length: 100 }, (_, i) => `n${i}`);
    const ids = `hub ${siblings.join(" ")}`;
    const links = siblings.map((id) => `${id}>hub`).join(" ");
    const { positions } = shown(graph(ids, links), name);
    const at = spot(
      positions.update(graph(`${ids} new`, `${links} new>n50`), name, {})
        .positions,
    );
    const nearest = [...siblings, "hub"].reduce((best, id) =>
      distance(at(id), at("new")) < distance(at(best), at("new")) ? id : best,
    );
    expect(nearest).toBe("n50");
  },
);

const dragged = { x: 1234, y: -567 };

test("a moved node has its new place, and keeps it while the data change", () => {
  const { positions, start } = shown(data, "grid");
  positions.move("a", dragged);
  const same = positions.update(data, "grid", {});
  expect(same.fit).toBe(false);
  expect(same.positions.get("a")).toEqual(dragged);
  expect(same.positions.get("b")).toEqual(start.positions.get("b"));
  const next = positions.update(more, "grid", {});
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
  expect(positions.update(data, name, {})).toEqual(full(data, name));
});

test("a move of an id without a place is ignored, also when its node comes later", () => {
  const { positions } = shown(data, "grid");
  positions.move("e", dragged);
  const untouched = shown(data, "grid").positions;
  expect(positions.update(data, "grid", {}).positions.has("e")).toBe(false);
  expect(positions.update(more, "grid", {})).toEqual(
    untouched.update(more, "grid", {}),
  );
});
