// The names of chosen edges and of the pointed one, on a canvas that records. A node here has no label, so all that is
// written is an edge's.
import { afterEach, expect, test, vi } from "vitest";
import { cleared, edgeGraph, type Named } from "../../test/edge-stage.ts";

afterEach(cleared);

const binds: Named = { id: "e", source: "a", target: "d", label: "binds" };
const typed: Named = { id: "f", source: "b", target: "c", type: "drains" };

type Written = ReturnType<Awaited<ReturnType<typeof edgeGraph>>["written"]>;

/** Two texts of which one lies over the other */
const overlaps = (all: Written) =>
  all.flatMap((a, i) =>
    all
      .slice(i + 1)
      .filter(
        (b) =>
          Math.abs(a.y - b.y) < a.height &&
          a.x < b.x + b.width &&
          b.x < a.x + a.width,
      )
      .map((b) => [a.text, b.text]),
  );

test("each chosen edge has its name written on it, its label or its type in words, and none has once it is not chosen", async () => {
  const typeLabels = { edge: { drains: "drainsinto" } };
  const it = await edgeGraph([binds, typed], { typeLabels });
  expect(it.texts()).toEqual([]);
  await it.set({ selectedEdges: ["e", "f"] });
  expect(it.texts().sort()).toEqual(["binds", "drainsinto"]);
  await it.set({ selectedEdges: [] });
  expect(it.texts()).toEqual([]);
});

test("the pointed edge has its name written on it", async () => {
  const it = await edgeGraph([binds, typed]);
  await it.set({ pointedEdge: "e" });
  expect(it.texts()).toEqual(["binds"]);
  await it.set({ pointedEdge: undefined });
  expect(it.texts()).toEqual([]);
});

// 54 letters, in words
const LONG = "is an anatomic structure that drains lymph from region";

test("a long name is written whole on several lines, all within a view of 580 pixels", async () => {
  expect(LONG).toHaveLength(54);
  const it = await edgeGraph(
    [{ ...binds, label: LONG }],
    { selectedEdges: ["e"] },
    // So wide a letter that one line would not fit
    { view: { width: 580, height: 600 }, share: 0.75 },
  );
  const lines = it.written();
  expect(lines.map(({ text }) => text).join(" ")).toBe(LONG);
  expect(lines.length).toBeGreaterThan(1);
  for (const { x, width } of lines) {
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(580);
  }
});

test("the names of two chosen edges that cross in their middles are not written over each other", async () => {
  const other: Named = { id: "f", source: "b", target: "c", label: "drives" };
  const it = await edgeGraph([binds, other], { selectedEdges: ["e", "f"] });
  const all = it.written();
  expect(all.map(({ text }) => text).sort()).toEqual(["binds", "drives"]);
  expect(overlaps(all)).toEqual([]);
});

// Thirty names of 80 by 19 pixels have no room side by side in a view of 240 by 110
const CROWD: Named[] = Array.from({ length: 30 }, (_, i) => ({
  id: `${i}`,
  source: "a",
  target: "b",
  label: `relation${String(i).padStart(2, "0")}`,
}));
const small = {
  at: { a: { x: 0, y: 0 }, b: { x: 400, y: 0 } },
  view: { width: 240, height: 110 },
};
const all = CROWD.map(({ id }) => id as string);

test("where not all names have room, those of the edges that were named first are written, the pointed one before all", async () => {
  const it = await edgeGraph(CROWD, { selectedEdges: all }, small);
  const first = it.texts();
  expect(first).toContain("relation00");
  expect(first.length).toBeLessThan(30);
  expect(overlaps(it.written())).toEqual([]);

  await it.set({ selectedEdges: [...all].reverse() });
  expect(it.texts()).toContain("relation29");
  expect(it.texts()).not.toContain("relation00");

  await it.set({ pointedEdge: "0" });
  expect(it.texts()).toContain("relation00");
  expect(overlaps(it.written())).toEqual([]);
});

test("where not all names have room, that of the edge under the pointer is written before the chosen ones", async () => {
  const it = await edgeGraph(CROWD, { selectedEdges: all }, small);
  expect(it.texts()).toContain("relation00");
  expect(it.texts()).not.toContain("relation29");
  it.pointTo(CROWD[29]);
  expect(it.texts()).toContain("relation29");
  expect(overlaps(it.written())).toEqual([]);
});

test("of very many chosen edges only the first are looked at for a name, so that each picture is soon there", async () => {
  // Side by side between two nodes, most of them far out of view
  const many = Array.from({ length: 1000 }, (_, i): Named => ({
    ...{ id: `e${i}`, source: "a", target: "b", label: `name ${i}` },
  }));
  const it = await edgeGraph(many, {
    selectedEdges: many.map(({ id }) => id as string).reverse(),
  });
  const read = vi.spyOn(it.sigma.graph, "extremities");
  expect(it.texts().length).toBeGreaterThan(0);
  expect(read.mock.calls.length).toBeGreaterThan(100);
  expect(read.mock.calls.length).toBeLessThan(700);
});
