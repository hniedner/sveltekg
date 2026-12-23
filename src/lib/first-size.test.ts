// A graph that is drawn while it is hidden, as on a tab that is not open, and then seen. With a real drawing:
// site/browser/first-size.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Too wide for a narrow view side by side
const nodes = ["a", "b", "c", "d"].map((id) => ({
  id,
  label: `${id} with a name that is long`,
}));
const edges = ["b>a", "c>b", "d>c"].map((edge) => {
  const [source, target] = edge.split(">");
  return { source, target };
});
const HIERARCHY = { nodes, edges, layout: "hierarchy" } as const;

type Graph = Awaited<ReturnType<typeof drawnGraph>>;
const form = ({ spot }: Graph) => {
  const all = nodes.map(({ id }) => spot(id)!);
  const long = (axis: "x" | "y") =>
    Math.max(...all.map((at) => at[axis])) -
    Math.min(...all.map((at) => at[axis]));
  return long("x") > long("y") ? "side by side" : "one column";
};

test("laid out while it is hidden, it is laid out for the first size it has, once", async () => {
  const it = await drawnGraph(HIERARCHY);
  // For the usual view
  expect(form(it)).toBe("side by side");
  expect(it.after(() => it.resize(0, 0))).toEqual([]);
  expect(it.after(() => it.resize(300, 480))).toEqual(["show a b c d", "fit"]);
  expect(form(it)).toBe("one column");
  // Now the user has seen it
  expect(it.after(() => it.resize(1280, 720))).toEqual([]);
  expect(form(it)).toBe("one column");
});

test("hidden after it was seen, it stays as it is, and grows as in the view it had", async () => {
  const it = await drawnGraph(HIERARCHY);
  it.resize(300, 480);
  it.after(() => undefined);
  expect(it.after(() => it.resize(0, 0))).toEqual([]);
  await it.change({
    nodes: [...nodes, { id: "e", label: "e" }],
    edges: [...edges, { source: "e", target: "a" }],
  });
  expect(it.since()).not.toContain("fit");
  while (it.waiting()) it.frame();
  expect(form(it)).toBe("one column");
  expect(it.after(() => it.resize(300, 480))).toEqual([]);
});
