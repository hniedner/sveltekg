// A graph that is drawn while it is hidden, as on a tab that is not open, and then seen. With a real drawing:
// site/browser/first-size.spec.ts
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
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

const HIDDEN = { width: 0, height: 0 };
const LAID_OUT = ["show a b c d", "fit"];

// With the time that a size must stay under the test's hand
async function hidden(view = HIDDEN) {
  const it = await drawnGraph(HIERARCHY, { view });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const open = (steps: [width: number, height: number][], each = 16) =>
    it.after(() =>
      steps.forEach(([width, height]) => {
        it.resize(width, height);
        vi.advanceTimersByTime(each);
      }),
    );
  const wait = () => it.after(() => vi.advanceTimersByTime(1000));
  return { ...it, open, wait };
}

test("laid out while it is hidden, it is laid out for the first size it has, once", async () => {
  const it = await hidden();
  // For the usual view
  expect(form(it)).toBe("side by side");
  expect([...it.open([[0, 0]]), ...it.wait()]).toEqual([]);
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual(LAID_OUT);
  expect(form(it)).toBe("one column");
  // Now the user has seen it
  expect([...it.open([[1280, 720]]), ...it.wait()]).toEqual([]);
  expect(form(it)).toBe("one column");
});

test.each([
  ["hidden", HIDDEN],
  ["seen at its first few pixels", { width: 6, height: 480 }],
])(
  "%s, and opened in steps, it is laid out once, for the size at which it stays",
  async (_, first) => {
    const it = await hidden(first);
    const steps = [6, 60, 200, 700, 1280].map((width): [number, number] => [
      width,
      480,
    ]);
    expect(it.open(steps)).toEqual([]);
    expect(it.wait()).toEqual(LAID_OUT);
    expect(form(it)).toBe("side by side");
    expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
  },
);

test("seen from the start, it is laid out once", async () => {
  const it = await hidden({ width: 300, height: 480 });
  expect(form(it)).toBe("one column");
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
});

test("hidden after it was seen, it stays as it is, and grows as in the view it had", async () => {
  const it = await hidden();
  it.open([[300, 480]]);
  it.wait();
  expect([...it.open([[0, 0]]), ...it.wait()]).toEqual([]);
  await it.change({
    nodes: [...nodes, { id: "e", label: "e" }],
    edges: [...edges, { source: "e", target: "a" }],
  });
  expect(it.since()).not.toContain("fit");
  while (it.waiting()) it.frame();
  expect(form(it)).toBe("one column");
  expect([...it.open([[300, 480]]), ...it.wait()]).toEqual([]);
});

test("the last node that is flown to while the graph is hidden is where the view goes once it is seen", async () => {
  const it = await hidden();
  it.after(() => it.graph.flyTo("b"));
  it.after(() => it.graph.flyTo("d"));
  it.open([[300, 480]]);
  expect(it.wait()).toEqual([...LAID_OUT, "glide to d"]);
  // Done, and not again with the next change
  expect(it.after(() => it.graph.zoomIn())).toEqual(["zoom 1"]);
});

test("a graph that is taken away before its size is at rest is not laid out again", async () => {
  const it = await hidden();
  it.open([[300, 480]]);
  it.leave();
  it.since();
  expect(it.wait()).toEqual([]);
});
