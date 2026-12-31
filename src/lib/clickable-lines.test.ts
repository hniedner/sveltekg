// The drawing is told whether its lines can be clicked, by which the pointer says so over them.
import { afterEach, expect, test, vi } from "vitest";
import { drawnGraph } from "../../test/drawn-graph.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("lines can be clicked while, and only while, the application hears of clicks on edges", async () => {
  const { clickable, change } = await drawnGraph();
  expect(clickable()).toBe(false);
  await change({ onedgeclick: () => undefined });
  expect(clickable()).toBe(true);
  await change({ onedgeclick: undefined });
  expect(clickable()).toBe(false);
});
