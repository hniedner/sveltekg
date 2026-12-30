// The lines of chosen edges and of the one that is pointed at from outside: how the drawing library is told to draw
// them. Their names: edge-names.test.ts
import { afterEach, expect, test, vi } from "vitest";
import {
  cleared,
  edgeGraph,
  type Lines,
  type Named,
} from "../../test/edge-stage.ts";

afterEach(cleared);

const one: Named = { id: "e", source: "a", target: "b", label: "binds" };
const two: Named = { id: "1", source: "c", target: "d", label: "drives" };
const numbered: Named = {
  id: 1 as unknown as string,
  source: "a",
  target: "c",
  label: "holds",
};
const edges = [one, two, numbered];

// As the light ground has them: the amber of a selected node, the colour of what is hovered
const CHOSEN = { color: "#d97706", width: 4, isOnTop: true };
const HOVERED = "#111827";

const rest = ({ looks }: Lines) => edges.map(looks);
const chosenOf = (it: Lines) =>
  edges.filter((edge) => it.looks(edge).color === CHOSEN.color);

test("a chosen edge is drawn over the others, amber and 4 pixels wide, and the others stay as they were", async () => {
  const it = await edgeGraph(edges);
  const [, ...others] = rest(it);
  await it.set({ selectedEdges: ["e"] });
  expect(it.looks(one)).toEqual(CHOSEN);
  expect([two, numbered].map(it.looks)).toEqual(others);
  await it.set({ selectedEdges: [] });
  expect(it.looks(one)).toEqual(rest(it)[0]);
  expect(chosenOf(it)).toEqual([]);
});

test.each<[string, unknown, Named[]]>([
  ["from the first picture on", ["e"], [one]],
  ["by a Set", new Set(["e"]), [one]],
  ["by the text 1, which is not the number 1", ["1"], [two]],
  ["by the number 1", [1], [numbered]],
  ["with ids that are unknown", ["nobody", "e"], [one]],
])("edges are chosen %s", async (_, selectedEdges, chosen) => {
  const it = await edgeGraph(edges, { selectedEdges });
  expect(chosenOf(it)).toEqual(chosen);
});

// A guard: a text is no list of the letters in it
test("a list that holds nothing where an id was meant chooses no edge without an id", async () => {
  const plain: Named = { source: "a", target: "b", label: "binds" };
  const it = await edgeGraph([plain, two], { selectedEdges: [undefined] });
  expect(it.looks(plain)).toMatchObject({ isOnTop: false });
  expect(it.texts()).not.toContain("binds");
});

test("an empty text is an id as any other, for a chosen edge and a pointed one", async () => {
  const empty: Named = { id: "", source: "a", target: "b", label: "binds" };
  const chosen = await edgeGraph([empty], { selectedEdges: [""] });
  expect(chosen.looks(empty)).toMatchObject({ isOnTop: true, width: 4 });
  cleared();
  const pointed = await edgeGraph([empty], { pointedEdge: "" });
  expect(pointed.looks(empty)).toMatchObject({ isOnTop: true });
});

test("selectedEdges that is a text chooses nothing", async () => {
  const it = await edgeGraph(edges, { selectedEdges: "e1" });
  expect(chosenOf(it)).toEqual([]);
});

test("a hidden edge may stay chosen, and is drawn so once it is shown again", async () => {
  const it = await edgeGraph(edges, { selectedEdges: ["e", "1"] });
  await it.set({ showEdge: (edge: Named) => edge.id !== "e" });
  expect(it.sigma.graph.size).toBe(2);
  expect(it.looks(two)).toEqual(CHOSEN);
  await it.set({ showEdge: () => true });
  expect(it.looks(one)).toEqual(CHOSEN);
});

test("a chosen edge stays chosen when the data change", async () => {
  const it = await edgeGraph(edges, { selectedEdges: ["e"] });
  await it.set({ edges: [two, one] });
  expect(it.looks(one)).toEqual(CHOSEN);
  expect(it.looks(two).color).not.toBe(CHOSEN.color);
});

test("the application says how a chosen edge looks, field by field", async () => {
  const graphStyle = { states: { edge: { selected: { color: "#123456" } } } };
  const it = await edgeGraph(edges, { graphStyle, selectedEdges: ["e"] });
  expect(it.looks(one)).toEqual({ ...CHOSEN, color: "#123456" });
});

test("a look of the application's that cannot be used is told, and the usual one stands in", async () => {
  const ondataissue = vi.fn();
  const graphStyle = { states: { edge: { selected: { color: "nope" } } } };
  const it = await edgeGraph(edges, {
    ...{ graphStyle, ondataissue, selectedEdges: ["e"] },
  });
  expect(it.looks(one)).toEqual(CHOSEN);
  expect(ondataissue).toHaveBeenCalledWith(
    expect.objectContaining({ kind: "unusable-style", value: "nope" }),
  );
});

test("chosen goes over hovered, and hovered over muted", async () => {
  const graphStyle = {
    states: { edge: { muted: { color: "#eeeeee", width: 1 } } },
  };
  // In the spotlight of c the edge from a to b is muted
  const it = await edgeGraph(edges, { graphStyle, spotlight: "d" });
  expect(it.looks(one)).toMatchObject({ color: "#eeeeee", width: 1 });
  it.pointTo(one);
  // Hovered says a colour, and nothing of the width
  expect(it.looks(one)).toMatchObject({ color: HOVERED, width: 1 });
  await it.set({ selectedEdges: ["e"] });
  expect(it.looks(one)).toEqual(CHOSEN);
});

test("the edge that is pointed at from outside looks hovered until another one or none is", async () => {
  const onedgepoint = vi.fn();
  const it = await edgeGraph(edges, { onedgepoint });
  const [first, second] = rest(it);
  await it.set({ pointedEdge: "e" });
  expect(it.looks(one)).toMatchObject({ color: HOVERED, isOnTop: true });
  await it.set({ pointedEdge: "1" });
  expect(it.looks(one)).toEqual(first);
  expect(it.looks(two)).toMatchObject({ color: HOVERED, isOnTop: true });
  await it.set({ pointedEdge: "nobody" });
  expect(it.looks(two)).toEqual(second);
  expect(onedgepoint).not.toHaveBeenCalled();
});

// A guard: choosing and pointing move nothing
test("choosing an edge and pointing at one lay nothing out and move neither nodes nor view", async () => {
  const layout = vi.fn(
    ({ nodes }: { nodes: readonly { id: string }[] }) =>
      new Map(nodes.map(({ id }, i) => [id, { x: 100 * i, y: 50 * (i % 2) }])),
  );
  const it = await edgeGraph(edges, { layout });
  const [spots, seen] = [it.spots(), it.seen()];
  await it.set({ selectedEdges: ["e"], pointedEdge: "1" });
  expect(layout).toHaveBeenCalledTimes(1);
  expect(it.spots()).toEqual(spots);
  expect(it.seen()).toEqual(seen);
});
