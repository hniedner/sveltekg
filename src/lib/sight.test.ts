// At which share of their size lines are drawn while the view is zoomed, and when that is another way than before.
import { expect, test, vi } from "vitest";
import { followSight } from "./edge-look.ts";

function followed() {
  let share = 1;
  const changed = vi.fn();
  const element = document.createElement("div");
  // In the page, where it has a colour
  document.body.append(element);
  const sight = followSight(element, () => share, changed);
  const at = (now: number) => {
    share = now;
    return sight().share;
  };
  return { at, changed };
}

test.each([1, 0.8, 0.5, 0.3, 0.1])(
  "zoomed out to %f, lines are no larger than the nodes and not much smaller",
  (share) => {
    const drawn = followed().at(share);
    expect(drawn).toBeLessThanOrEqual(share);
    expect(drawn).toBeGreaterThan(share / 1.5);
  },
);

test("further out than any reading, lines keep a size", () => {
  expect(followed().at(0)).toBeGreaterThan(0.02);
});

test("another way of seeing is told once, and the same one not again", () => {
  const { at, changed } = followed();
  at(1);
  at(1);
  expect(changed).not.toHaveBeenCalled();
  at(0.3);
  at(0.3);
  expect(changed).toHaveBeenCalledTimes(1);
});
