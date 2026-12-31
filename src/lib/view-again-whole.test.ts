// Once the whole graph is shown again after a change, a view that is sent to some nodes goes along with them.
import { expect, test } from "vitest";
import { rows, staged } from "../../test/view-stage.ts";

test("after a changed graph is shown whole again the view goes along with the node it is sent to", () => {
  const { data, places, a } = rows(100);
  const few = rows(9);
  const seen = staged(few.data, few.places);
  seen.show(data, places);
  seen.arrive(places, true);
  seen.it.fitTo(["n0"], true);
  const before = seen.it.spot("n0")!;
  const moved = new Map(places).set("n0", { x: a.x - 200, y: a.y });
  seen.move(moved);
  expect(seen.it.spot("n0")!.x).toBeCloseTo(before.x, 6);
});
