// As long-keys-server.test.ts, for what only a graph that is drawn, or a menu that is open, looks up: under Node, as a
// test of an application runs them.
import { fireEvent, render } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";
import { GraphMenu } from "./index.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const MANY = 3_000;

// Texts that no test has had before, of one length, that differ at their ends alone, and flat as `JSON.parse` gives them
let made = 0;
const texts = (length: number): string[] =>
  JSON.parse(
    JSON.stringify(
      Array.from({ length: MANY }, () => `${made++}`.padStart(length, "t")),
    ),
  ) as string[];

// Not `performance.now`, which stands still under the drawing's clock
const timed = async <Of>(act: () => Of | Promise<Of>) => {
  const from = process.hrtime.bigint();
  const result = await act();
  return { result, took: Number(process.hrtime.bigint() - from) / 1e6 };
};

/** Once with short texts, to warm up, once more for the measure, and then with long ones */
async function against<Of>(
  scene: (
    length: number,
  ) => (() => Of | Promise<Of>) | Promise<() => Of | Promise<Of>>,
) {
  const run = async (length: number) => timed(await scene(length));
  await run(10);
  const short = (await run(10)).took;
  const long = await run(17_000);
  return { ...long, most: 3 * short + 1_000 };
}

test("fitNodes() with 3,000 ids of 17,000 characters moves to the others, and soon", async () => {
  const { result, took, most } = await against(async (length) => {
    const drawn = await drawnGraph();
    const ids = [...texts(length), "a"];
    return () => drawn.after(() => drawn.graph.fitNodes(ids));
  });
  expect(took).toBeLessThan(most);
  expect(result).toEqual(["fit a"]);
}, 300_000);

test.each([
  ["3,000 types of hierarchy edges", "auto", "hierarchyTypes", "is_a"],
  ["3,000 nodes for its middle", "radial", "center", "b"],
] as const)(
  "layout options with %s of 17,000 characters lay out as without them, and soon",
  async (_, layout, option, usable) => {
    const draw = async (list: readonly string[]) => {
      const drawn = await drawnGraph({
        layout,
        layoutOptions: { [option]: list },
      });
      return () => ["a", "b", "c"].map((id) => drawn.spot(id));
    };
    const expected = (await draw([usable]))();
    // The usable one says something: without it the places are others
    expect((await draw(["none"]))()).not.toEqual(expected);
    const { result, took, most } = await against((length) => {
      const list = [...texts(length), usable];
      return () => draw(list);
    });
    expect(took).toBeLessThan(most);
    expect(result()).toEqual(expected);
  },
  300_000,
);

test("a nodeStyle that answers with 3,000 shapes of 17,000 characters is told of each, and soon", async () => {
  const { result, took, most } = await against((length) => {
    const shapes = texts(length);
    const nodes = shapes.map((_, i) => ({ id: `${i}`, label: "" }));
    const ondataissue = vi.fn();
    return async () => {
      await drawnGraph({
        nodes,
        edges: [],
        ondataissue,
        nodeStyle: ({ id }) => ({ shape: shapes[Number(id)] as "circle" }),
      });
      return ondataissue;
    };
  });
  expect(took).toBeLessThan(most);
  expect(result).toHaveBeenCalledTimes(MANY);
  expect(result).toHaveBeenLastCalledWith(
    expect.objectContaining({ kind: "unusable-style", field: "shape" }),
  );
}, 300_000);

test("a menu with 3,000 items of 17,000 characters opens soon, and its others can be chosen", async () => {
  const onselect = vi.fn();
  const { result, took, most } = await against((length) => {
    const items = [...texts(length), "Expand"].map((label) => ({
      label,
      onselect,
    }));
    return () =>
      render(GraphMenu, {
        ...{ at: { x: 1, y: 1 }, items },
        ...{ label: "Heart", onclose: () => undefined },
      });
  });
  flushSync();
  expect(took).toBeLessThan(most);
  const last = [...result.container.querySelectorAll("[role=menuitem]")].at(
    -1,
  )!;
  expect(last.textContent.trim()).toBe("Expand");
  await fireEvent.click(last);
  expect(onselect).toHaveBeenCalledOnce();
}, 300_000);
