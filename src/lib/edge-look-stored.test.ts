// The look of a chosen edge: by default on each ground, and in a look that is stored.
import { expect, test } from "vitest";
import { readLook, writeLook, type GraphLook } from "./index.ts";
import { resolveStyles } from "./style.ts";

const edge = { source: "a", target: "b" };
type OfEdge = Partial<Record<"selected", object>>;
const chosen = (graphStyle?: object) => {
  const { states, onDark } = resolveStyles(
    { nodes: [], edges: [edge] },
    { graphStyle: graphStyle },
  );
  return [states, onDark].map((ground) => (ground.edge as OfEdge).selected);
};

test("a chosen edge has the amber of a selected node on each ground, and is 4 pixels wide", () => {
  expect(chosen()).toEqual([
    { color: "#d97706", width: 4 },
    { color: "#f59e0b", width: 4 },
  ]);
});

const selected = { color: { light: "#111111", dark: "#eeeeee" }, width: 6 };
const look = (of: object) =>
  ({ graphStyle: { states: { edge: { selected: of } } } }) as GraphLook;

test("a pair of colours of the application's gives each ground its side", () => {
  expect(chosen(look(selected).graphStyle)).toEqual([
    { color: "#111111", width: 6 },
    { color: "#eeeeee", width: 6 },
  ]);
});

test("the look of a chosen edge is written and read again as it was", () => {
  expect(readLook(writeLook(look(selected)))).toEqual({
    look: look(selected),
    issues: [],
  });
});

test("in a stored look of a chosen edge what cannot be used is left out and named, and the rest is read", () => {
  const text = JSON.stringify({
    version: 1,
    ...look({ color: "nope", width: 3, curved: true }),
  });
  const { look: read, issues } = readLook(text);
  expect(read).toEqual(look({ width: 3 }));
  expect(issues.map(({ field }) => field).sort()).toEqual([
    "graphStyle.states.edge.selected.color",
    "graphStyle.states.edge.selected.curved",
  ]);
});
