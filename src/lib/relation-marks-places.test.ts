// A guard: a kind of relation that is given a mark, or loses it, is drawn anew where it is. Over the package's real drawing
// and a fake of the library (test/fake-sigma.ts).
import { afterEach, expect, test, vi } from "vitest";
import { realGraph, SQUARE } from "../../test/real-drawing.ts";
import { styleWith } from "../../test/rules-stage.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const excluding = (mark?: string) =>
  styleWith({ edgeTypes: { excludes: { color: "#d00000", mark } } });

test("a mark that is given or taken away lays nothing out and moves nothing", async () => {
  const at = SQUARE;
  const nodes = Object.keys(at).map((id) => ({ id, label: "" }));
  const edges = [{ source: "a", target: "b", type: "excludes" }];
  const layout = vi.fn(() => new Map(Object.entries(at)));
  const onlayout = vi.fn();
  const real = await realGraph(at, {
    ...{ nodes, edges, layout, onlayout, graphStyle: excluding() },
  });
  real.act(() => real.graph.zoomIn());
  real.dragNode("b", -50, 30);
  const [places, view] = [real.spots(), real.seen()];
  for (const mark of ["struck", undefined]) {
    await real.data(at, { nodes, graphStyle: excluding(mark) });
    await vi.dynamicImportSettled();
    real.settle();
    expect(real.spots()).toEqual(places);
    expect(real.seen()).toEqual(view);
  }
  expect(layout).toHaveBeenCalledOnce();
  expect(onlayout).toHaveBeenCalledOnce();
});
