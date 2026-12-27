// Where the view lands for a node that is out of it, and what a move by the user, another size and the end of a layout
// leave of what it was sent to. The camera is a fake
import { expect, test } from "vitest";
import {
  crowded,
  later,
  placed,
  start,
  viewed,
  zoomable,
} from "../../test/views.ts";
import type { view } from "./view.ts";
import { endAt } from "../../test/view-stage.ts";

type View = ReturnType<typeof view>;

test.each([
  ["left of the view", { x: -300, y: 200 }, { x: 200, y: 200 }],
  ["right of it", { x: 2000, y: 200 }, { x: 600, y: 200 }],
  ["above it", { x: 400, y: -300 }, { x: 400, y: 100 }],
  ["below it", { x: 400, y: 900 }, { x: 400, y: 300 }],
  ["cut by its edge", { x: 5, y: 398 }, { x: 200, y: 300 }],
])(
  "a node %s comes a quarter into it from that side, to show what lies beyond it too",
  (_, node, there) => {
    const { it, seen } = placed(1, { node });
    it.reveal("node", true);
    expect(seen("node").x).toBeCloseTo(there.x, 6);
    expect(seen("node").y).toBeCloseTo(there.y, 6);
  },
);

test("a node that is seen well stays where it is, also nearer to the edge than that", () => {
  const { it, now } = placed(1, { node: { x: 60, y: 350 } });
  const before = now();
  it.reveal("node", true);
  expect(now()).toEqual(before);
});

test("in a very small view a node that was revealed stays when it is revealed once more", () => {
  const { it, now, seen } = placed(
    1,
    { node: { x: -16, y: 32 } },
    { width: 64, height: 64 },
  );
  it.reveal("node", true);
  expect(seen("node")).toEqual({ x: 16, y: 32 });
  const before = now();
  it.reveal("node", true);
  expect(now()).toEqual(before);
});

test("pan goes to the right and upwards", () => {
  const { it, now } = placed();
  it.pan(0.25, 0.25, true);
  expect(now().x).toBeGreaterThan(0.5);
  // Upwards in the graph is more
  expect(now().y).toBeGreaterThan(0.5);
});

test("a graph that is shown whole is so again in a view of another size, but not in one of the same", () => {
  const { it, since, resize } = viewed();
  resize(1121, 121);
  it.fit(start);
  const whole = since();
  it.resized();
  expect(since()).toEqual([]);
  for (const [width, height] of [
    // The same digits
    [112, 1121],
    [500, 400],
  ]) {
    resize(width, height);
    it.resized();
    expect(since()).toEqual(whole);
  }
  it.leave();
  resize(800, 400);
  it.resized();
  expect(since()).toEqual([]);
});

test("a view that is sent to a node first of all goes with it, and is there when it arrives", () => {
  const { it, since } = viewed();
  it.glideTo("a");
  since();
  it.follow(later, true);
  expect(since()).toEqual(["box from 5", "stop", "jump to 5 at 0.5"]);
});

test("a glimpse has the room beside the graph for its labels that the whole graph has", () => {
  const { it, boxes } = viewed(1, () => [endAt({ x: 1, y: 0 }, 500)]);
  it.fit(start);
  const whole = boxes.splice(0);
  expect(whole.at(-1)).not.toEqual(whole[0]);
  it.glimpse(start);
  expect(boxes).toEqual(whole);
});

test("nodes that have arrived further apart are drawn larger, also where the view goes with nothing", () => {
  const { it, spread } = crowded();
  it.measure(10);
  const before = it.share();
  it.follow(spread(1.5), true);
  expect(it.share()).toBeCloseTo(1.5 * before, 10);
});

test.each<[string, (it: View) => void]>([
  ["moved the view", (it) => it.leave()],
  ["zoomed", (it) => it.zoom(-1, true)],
  ["pressed on the drawing", (it) => it.press()],
])(
  "a view that was closer than the graph allows by now comes as close no more once the user has %s",
  (_, act) => {
    const { it, limit, wheel } = crowded();
    wheel(0.01);
    it.measure(10);
    expect(limit()).toBe(0.01);
    wheel(1);
    act(it);
    expect(limit()).toBe(1 / 20);
  },
);

test("a press that stops a glide of the drawing library's own leaves the view where it is by then", () => {
  const { it, now, library, half } = zoomable();
  it.fit(start);
  library(4);
  half();
  const before = now();
  it.press();
  it.lift();
  expect(now()).toEqual(before);
});

test.each<[string, (it: View) => void]>([
  ["a press", (it) => it.press()],
  ["a move by the user", (it) => it.leave()],
  ["a still step", (it) => it.zoom(1, true)],
])(
  "after %s a step during the drawing library's own glide counts from where the view is, not from where an earlier one went",
  (_, end) => {
    const { it, now, library, half, arrive } = zoomable();
    it.zoom(3, false);
    end(it);
    library(2);
    half();
    const { ratio } = now();
    it.zoom(1, false);
    arrive();
    expect(now().ratio).toBeCloseTo(ratio / 1.5, 10);
  },
);
