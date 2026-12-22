// New nodes among places that no layout of the package answers, but one of the application's own may.
import { expect, test } from "vitest";
import type { Place } from "./place.ts";
import { placeNew } from "./place-new.ts";
import { graph } from "../../../test/graphs.ts";

const isFinitePlace = ({ x, y }: Place) =>
  Number.isFinite(x) && Number.isFinite(y);

test("among nodes that all stand on one point, new ones get places of their own, and soon", () => {
  const old = Array.from({ length: 1000 }, (_, i) => `a${i}`);
  const added = old.map((_, i) => `b${i}`);
  const data = graph(
    [...old, ...added].join(" "),
    old.map((id, i) => `${id}>b${i}`).join(" "),
  );
  const places = placeNew(data, new Map(old.map((id) => [id, { x: 0, y: 0 }])));
  const spots = added.map((id) => places.get(id)!);
  expect(new Set(spots.map(({ x, y }) => `${x} ${y}`)).size).toBe(1000);
});

test("where the numbers are too coarse to tell two places apart, a new node still gets one", () => {
  // So close that the usual distance vanishes beside the far one's
  const before = new Map([
    ["a", { x: 0, y: 0 }],
    ["b", { x: 1e-9, y: 0 }],
    ["c", { x: 2e-9, y: 0 }],
    ["far", { x: 1e9, y: 1e9 }],
  ]);
  const places = placeNew(graph("a b c far new", "new>far"), before);
  expect(isFinitePlace(places.get("new")!)).toBe(true);
});
