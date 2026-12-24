// Where a node that is new to a hierarchy comes to stand among those that have their places.
import { expect, test } from "vitest";
import { graph } from "../../../test/graphs.ts";
import { lettered, widthOf, WIDE } from "../../../test/ranks-places.ts";
import { drawHierarchy } from "./hierarchy.ts";

test("a new child of the root goes with the child it is joined with over the root, not behind all that stood", () => {
  // `b` and `c` with a child of theirs have their places, `b` on the left. The root has none yet, as `a`
  const data = lettered(
    graph("r a b c b1 c1", "a>r:is_a b>r:is_a c>r:is_a b1>b:is_a c1>c:is_a"),
    8,
  );
  const before = new Map(
    ["b", "c", "b1", "c1"].map((id) => [
      id,
      { x: id.startsWith("b") ? 100 : 400, y: 0 },
    ]),
  );
  const { places } = drawHierarchy(
    data,
    { direction: "BT" },
    { width: widthOf, line: 16, view: WIDE },
    before,
  );
  const x = (id: string) => places.get(id)!.x;
  expect(x("b")).toBeLessThan(x("c"));
  expect(x("a")).toBeLessThan(x("c"));
});
