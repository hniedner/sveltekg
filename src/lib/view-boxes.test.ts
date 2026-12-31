// A graph of boxes that is shown whole has all of each box in the view, not only the middles.
import { expect, test } from "vitest";
import { inLine, margins, staged } from "../../test/view-stage.ts";
import type { Sized } from "./box/drawn.ts";

test("the boxes at the ends of a row are inside the view", () => {
  const { data, places } = inLine(3);
  // Three boxes of 300 pixels, their middles 400 apart
  places.forEach(({ x, y }, id) =>
    (places as Map<string, object>).set(id, { x: 400 * x, y }),
  );
  const seen = staged(data, places);
  // As a box says it: what it needs beside the place of its node, in the units of the places at 1:1
  const widen: NonNullable<ReturnType<Sized["of"]>>["widen"] = (
    { x, y },
    at,
  ) => ({
    x: [Math.min(x[0], at.x - 150), Math.max(x[1], at.x + 150)],
    y: [Math.min(y[0], at.y - 20), Math.max(y[1], at.y + 20)],
  });
  const box = { w: 300, h: 40, widen } as ReturnType<Sized["of"]>;
  const sized = { of: () => box } as unknown as Sized;
  seen.it.measure(10, undefined, undefined, undefined, sized);
  seen.it.fit(places);
  const [first, second] = [...places.values()];
  // As large on the screen as the way from one node to the next says
  const zoom = seen.apart(first, second) / Math.abs(second.x - first.x);
  const { left, right } = margins(seen);
  expect(left).toBeGreaterThanOrEqual((300 / 2) * zoom);
  expect(right).toBeGreaterThanOrEqual((300 / 2) * zoom);
});
