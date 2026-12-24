// Which names of the radial layout in columns are given a side: those from which no line leads on, outwards.
import { expect, test } from "vitest";
import { draw, edgesOf, ids, WIDE } from "../../../test/radial-draws.ts";

const EDGES = edgesOf(
  ...ids("child", 7).map((id) => `${id}>middle`),
  ...ids("used", 6).map((id) => `middle>${id}:uses`),
  ...ids("deep", 3).map((id) => `${id}>child0`),
  ...["deeper>deep1", "other>used0:uses"],
);

test("beside the middle each name stands outwards from its column, on one line, with room for some of it", () => {
  const { names, at } = draw(EDGES, WIDE);
  const inner = ["child0", "deep1", "used0"];
  const leaves = [...ids("child", 7), ...ids("used", 6), ...ids("deep", 3)]
    .concat("deeper", "other")
    .filter((id) => !inner.includes(id));
  for (const id of leaves) {
    const name = names!.get(id)!;
    expect([id, name.side]).toEqual([id, at(id).x > 0 ? "right" : "left"]);
    expect(name.lines).toBe(1);
    // A few letters at least
    expect(name.width).toBeGreaterThan(30);
  }
  // From these lines lead on outwards: their names are not held to that side
  for (const id of inner) expect(names!.has(id)).toBe(false);
  expect(new Set(leaves.map((id) => at(id).x > 0)).size).toBe(2);
});
