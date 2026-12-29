// Only a graph whose look has a dashed or dotted line pays for it: its drawing is given other programs for its edges, once,
// and nothing else changes. Over the package's real drawing and a fake of the library (test/fake-sigma.ts).
import { screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { edgeProgramsOf, SOLID_PROGRAMS } from "../../test/line-kinds.ts";
import { styleWith } from "../../test/rules-stage.ts";
import {
  moved,
  realGraph,
  SQUARE,
  type Real,
} from "../../test/real-drawing.ts";
import type { GraphViewProps } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const EDGES = [
  { source: "a", target: "b", type: "excludes" },
  { source: "c", target: "d", type: "part_of" },
];
const NAMES = ["Heart", "Lung", "Chest", "Organ"];
const NODES = Object.keys(SQUARE).map((id, i) => ({ id, label: NAMES[i] }));
const excluding = (line?: string, more: object = {}) =>
  styleWith({ ...more, edgeTypes: { excludes: { line } } });

const graph = (props: Partial<GraphViewProps> = {}) =>
  realGraph(SQUARE, { nodes: NODES, edges: EDGES, ...props });

/** The application gives another look */
async function restyle(real: Real, graphStyle: object): Promise<void> {
  await real.data(SQUARE, { nodes: NODES, graphStyle });
  await vi.dynamicImportSettled();
  real.settle();
}

/** The first dashed or dotted line comes, for which the drawing is given other programs */
async function dash(real: Real, graphStyle = excluding("dashed")) {
  await real.data(SQUARE, { nodes: NODES, graphStyle });
  await vi.dynamicImportSettled();
  expect(real.sigma.exchanged).toHaveLength(1);
  real.settle();
}

const programs = (real: Real) => edgeProgramsOf(real.sigma);

test.each([undefined, "solid"])(
  "with the line %s the drawing has the programs it has without one, and stays the same",
  async (line) => {
    const real = await graph({ graphStyle: excluding(line) });
    expect(programs(real)).toEqual(SOLID_PROGRAMS);
    await restyle(real, excluding("solid", { edge: { line: "solid" } }));
    expect(programs(real)).toEqual(SOLID_PROGRAMS);
    expect(real.sigma.exchanged).toEqual([]);
  },
);

test.each(["dashed", "dotted"])(
  "a graph that is drawn with a %s line has other programs for it from the start, which are made once",
  async (line) => {
    const real = await graph({ graphStyle: excluding(line) });
    expect(programs(real)).not.toEqual(SOLID_PROGRAMS);
    expect(real.sigma.exchanged).toEqual([]);
    await restyle(real, excluding("dotted", { edge: { line: "dashed" } }));
    expect(real.sigma.exchanged).toEqual([]);
  },
);

test.each(["dashed", "dotted"])(
  "the first %s line that comes has the programs for edges exchanged, once, and no later one does",
  async (line) => {
    const real = await graph();
    expect(real.sigma.ended).toEqual([]);
    await dash(real, excluding(line));
    expect(real.sigma.exchanged).toEqual([{ isKilled: false }]);
    expect(real.sigma.ended.toSorted()).toEqual(["frame pass", "program"]);
    expect(programs(real)).not.toEqual(SOLID_PROGRAMS);
    await restyle(real, excluding("dashed", { edge: { line: "dashed" } }));
    await restyle(real, excluding("dotted", { edge: { line: "dotted" } }));
    expect(real.sigma.exchanged).toEqual([{ isKilled: false }]);
  },
);

test("with other programs the view is where it was, and so is a node that was dragged", async () => {
  const real = await graph();
  real.act(() => real.graph.zoomIn());
  real.drag(60, 40);
  real.dragNode("b", -50, 30);
  const before = real.spots();
  await dash(real);
  expect(Object.keys(real.spots())).toEqual(Object.keys(before));
  expect(moved(before, real.spots())).toEqual([]);
});

test("a drawing that the browser has taken away has the other programs when it is given back", async () => {
  const real = await graph();
  real.sigma.isLost = true;
  await restyle(real, excluding("dashed"));
  // None can be made now: the library makes them of these parts then
  expect(real.sigma.exchanged).toEqual([]);
  expect(programs(real)).not.toEqual(SOLID_PROGRAMS);
});

const marks = ({ sigma }: Real) =>
  Object.fromEntries(
    sigma.graph.mapNodes((key, { node }) => {
      const { selected, muted, pointed } = sigma.getNodeState(key) as Record<
        string,
        boolean
      >;
      return [node.id, { selected, muted, pointed }];
    }),
  );

test("with other programs the selected and the pointed node are marked as before", async () => {
  const real = await graph({ selected: ["a"], pointedNode: "c" });
  const before = marks(real);
  expect(before.a.selected).toBe(true);
  expect(before.c.pointed).toBe(true);
  await dash(real);
  expect(marks(real)).toEqual(before);
});

test("with other programs the focus stays on its node, and a click is heard once", async () => {
  const onnodeclick = vi.fn<(node: { readonly id: string }) => void>();
  const real = await graph({ onnodeclick });
  real.click("d");
  const focused = screen.getByRole("button", { name: /Organ/ });
  expect(document.activeElement).toBe(focused);
  await dash(real);
  expect(document.activeElement).toBe(
    screen.getByRole("button", { name: /Organ/ }),
  );
  onnodeclick.mockClear();
  real.click("b");
  expect(onnodeclick.mock.calls.map(([node]) => node.id)).toEqual(["b"]);
});

test("with other programs the graph is not laid out again, and nothing is told again", async () => {
  const layout = vi.fn(
    ({ nodes }: { nodes: readonly { id: string }[] }) =>
      new Map(nodes.map(({ id }) => [id, SQUARE[id]])),
  );
  const [onlayout, ondataissue] = [vi.fn(), vi.fn()];
  const faulty = { edge: { color: "none" } };
  const real = await graph({
    ...{ layout, onlayout, ondataissue },
    graphStyle: excluding(undefined, faulty),
  });
  const heard = () =>
    [layout, onlayout, ondataissue].map((one) => one.mock.calls.length);
  expect(heard()).toEqual([1, 1, 1]);
  await dash(real, excluding("dashed", faulty));
  flushSync();
  expect(heard()).toEqual([1, 1, 1]);
});

// How often the style functions are asked when the look changes so
async function askedFor(
  change: (real: Real) => Promise<void>,
): Promise<number[]> {
  const [nodeStyle, edgeStyle] = [vi.fn(), vi.fn()];
  const real = await graph({ nodeStyle, edgeStyle });
  nodeStyle.mockClear();
  edgeStyle.mockClear();
  await change(real);
  const asked = [nodeStyle.mock.calls.length, edgeStyle.mock.calls.length];
  real.leave();
  return asked;
}

test("with other programs the style functions are asked as often as for any change of the look", async () => {
  const usual = await askedFor((real) =>
    restyle(real, styleWith({ edge: { color: "#222222" } })),
  );
  expect(usual).toEqual([NODES.length, EDGES.length]);
  expect(await askedFor(dash)).toEqual(usual);
});

test("a graph that is taken away as the first dashed line comes leaves no drawing behind", async () => {
  const real = await graph();
  await real.data(SQUARE, { nodes: NODES, graphStyle: excluding("dashed") });
  real.leave();
  await vi.dynamicImportSettled();
  flushSync();
  expect(real.sigma.isKilled).toBe(true);
  expect(real.waiting()).toBe(0);
});
