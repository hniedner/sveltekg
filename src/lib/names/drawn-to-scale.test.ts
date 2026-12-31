// How the nodes of a graph grow as the view comes closer, by which the names are chosen.
import { expect, test } from "vitest";
import { phasesOf } from "./swell.ts";

test("a node that is drawn to scale grows in step with the zoom, from whichever zoom shows the whole graph", () => {
  // Half as large as at 1:1 where the whole graph is seen, which is at 2 pixels to a unit
  const [phase, ...more] = phasesOf(
    () => 0.5,
    2,
    10,
    () => true,
  );
  expect(more).toEqual([]);
  expect(phase).toEqual({ from: 0, to: Infinity, at: 0, by: 0.25 });
});
