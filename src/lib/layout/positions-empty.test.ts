// Positions with nothing in them: before the first data, and once what was there is forgotten and nothing new is shown.
import { expect, test } from "vitest";
import { layOut } from "./layout.ts";
import { Positions } from "./positions.ts";
import { graph } from "../../../test/graphs.ts";

const data = graph("a b c d", "b>a c>a d>c");
const more = graph("a b c d e f", "b>a c>a d>c e>c f>c");
const place = { x: 1, y: 2 };

function expectNothing(positions: Positions) {
  expect(positions.active).toBeUndefined();
  expect(positions.awaited).toBeUndefined();
  expect(positions.issues).toEqual([]);
  expect(positions.of("a")).toBeUndefined();
  expect(positions.move("a", place)).toBe(false);
  expect(positions.follow()).toBeUndefined();
  expect(positions.glide(0.5)).toBeUndefined();
}

test.each([true, false])(
  "before the first data there is nothing to tell, to move or to settle (without motion: %s)",
  (still) => {
    const positions = new Positions();
    expectNothing(positions);
    expect(positions.moving).toBeUndefined();
    expect(positions.settle(still)).toBe(false);
  },
);

test("a run whose graph is forgotten goes to its end and moves nothing, and the next graph is laid out as ever", () => {
  const positions = new Positions();
  positions.update(data, "force", {});
  const { run } = positions;
  positions.forget();
  expectNothing(positions);
  while (!run!.done) {
    run!.step();
    expect(positions.follow()).toBeUndefined();
  }
  expect(positions.run).toBeUndefined();
  expect(positions.update(more, "grid", {})).toEqual({
    positions: layOut(more, "grid", {}),
    fit: true,
  });
});

test("a glide whose graph is forgotten ends without a place", () => {
  const positions = new Positions();
  positions.update(data, "hierarchy", {});
  positions.update(more, "hierarchy", {});
  positions.settle(false);
  positions.forget();
  expectNothing(positions);
  expect(positions.glide(1)).toBeUndefined();
  expect(positions.moving).toBeUndefined();
});
