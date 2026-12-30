// Which of two lines that differ in their id alone a press was on, over the real drawing: the drawing looks the edge up
// again when the button is let go, and by then the data may be others.
import { afterEach, expect, test, vi } from "vitest";
import { cleared, edgeGraph } from "../../test/edge-stage.ts";

afterEach(cleared);

const EDGE = { source: "a", target: "b", label: "binds" };

// Two edges that differ in their id alone, and the second one pressed
async function twins() {
  const onedgeclick = vi.fn();
  const [one, two] = ["one", "two"].map((id) => ({ ...EDGE, id }));
  const it = await edgeGraph([one, two], { onedgeclick });
  expect(it.sigma.graph.size).toBe(2);
  it.down(two);
  return { ...it, onedgeclick, one, two };
}

test("of two edges that differ in their id alone the one that was pressed is handed out, also after the data have changed", async () => {
  const { set, up, onedgeclick, one, two } = await twins();
  const other = { source: "c", target: "d", id: "other" };
  await set({ edges: [other, one, two] });
  up();
  expect(onedgeclick.mock.calls).toHaveLength(1);
  expect(onedgeclick.mock.calls[0][0]).toBe(two);
});

test("an edge that goes between press and release tells nothing, though one that differs in its id alone stays", async () => {
  const { set, up, down, onedgeclick, one } = await twins();
  await set({ edges: [one] });
  up();
  expect(onedgeclick).not.toHaveBeenCalled();
  down(one);
  up();
  expect(onedgeclick.mock.calls.map(([edge]) => edge as object)).toEqual([one]);
});
