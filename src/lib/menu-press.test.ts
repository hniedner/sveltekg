// What on the drawing asks for a menu. With a real pointer: site/browser/context-menu.spec.ts
import type { Under } from "./drawing-types.ts";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { MenuPress, menuOf, pointOf } from "./menu-press.ts";
import { placeIn } from "./menu-place.ts";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const at = { x: 5, y: 6 };
const touchOf = (came: number, fingers: [number, number][]) => {
  const touches = fingers.map(([clientX, clientY]) => ({ clientX, clientY }));
  const changedTouches = touches.slice(-came);
  return {
    ...{ touches, changedTouches },
    preventDefault: vi.fn(),
  } as unknown as TouchEvent;
};
// The last of them has just come
const touch = (...fingers: [number, number][]) => touchOf(1, fingers);
const together = (...fingers: [number, number][]) =>
  touchOf(fingers.length, fingers);
const mouse = (button: number) =>
  new MouseEvent("mousedown", {
    button,
    clientX: 50,
    clientY: 60,
    cancelable: true,
  });

test("a finger that the browser takes to scroll the page asks for nothing and clicks nothing, nor does one that comes beside it, until fingers come anew", () => {
  const press = new MenuPress();
  const tell = vi.fn();
  press.down(touch([50, 60]), tell);
  press.cancel();
  vi.advanceTimersByTime(1000);
  expect(tell).not.toHaveBeenCalled();
  expect(press.isOther).toBe(true);
  // The page scrolls on
  press.down(touch([50, 60], [70, 60]), tell);
  expect(press.isOther).toBe(true);
  press.down(touch([50, 60]), tell);
  expect(press.isOther).toBe(false);
  press.cancel();
  // It has been lifted, and two come at once
  press.down(together([50, 60], [70, 60]), tell);
  expect(press.isOther).toBe(false);
  press.cancel();
  press.down(mouse(0), tell);
  expect(press.isOther).toBe(false);
});

test("a press is told of at once, and one that may yet be the page's when it has clicked or asked for a menu, once", () => {
  const press = new MenuPress();
  const heard: string[] = [];
  const pressed = () => void heard.push("press");
  const menu = () => void heard.push("menu");
  press.tell(pressed, false);
  press.taken();
  expect(heard.splice(0)).toEqual(["press"]);
  press.tell(pressed, true);
  expect(heard).toEqual([]);
  press.taken();
  press.taken();
  expect(heard.splice(0)).toEqual(["press"]);
  press.down(touch([50, 60]), menu);
  press.tell(pressed, true);
  vi.advanceTimersByTime(1000);
  expect(heard.splice(0)).toEqual(["press", "menu"]);
  // The browser asks for its menu, which it opens where the application has none
  press.down(touch([50, 60]), undefined);
  press.tell(pressed, true);
  press.menu(touch([50, 60]), undefined);
  expect(heard).toEqual(["press"]);
});

test("a finger that stays asks after half a second, where it is in the window, and then clicks and moves nothing until the next press", () => {
  const press = new MenuPress();
  const tell = vi.fn();
  press.down(touch([50, 60]), tell);
  // It moves nothing, as nobody knows yet what it will be
  expect(press.isStill).toBe(true);
  vi.advanceTimersByTime(499);
  expect(tell).not.toHaveBeenCalled();
  expect([press.isOther, press.isMenu]).toEqual([false, false]);
  vi.advanceTimersByTime(1);
  expect(tell.mock.calls).toEqual([[{ x: 50, y: 60 }]]);
  expect([press.isOther, press.isMenu]).toEqual([true, true]);
  // The browser would open its own by now
  const own = touch([50, 60]);
  press.menu(own, tell);
  expect(vi.mocked(own).preventDefault.mock.calls).toHaveLength(1);
  expect(tell).toHaveBeenCalledTimes(1);
  press.down(touch([50, 60]), undefined);
  expect([press.isOther, press.isMenu]).toEqual([false, false]);
});

test("where a finger is, and where one that is lifted was", () => {
  expect(pointOf(touch([50, 60], [70, 80]))).toEqual({ x: 50, y: 60 });
  const lifted = { touches: [], changedTouches: [{ clientX: 5, clientY: 6 }] };
  expect(pointOf(lifted as unknown as TouchEvent)).toEqual(at);
});

test.each<[string, (press: MenuPress) => void]>([
  ["moves on or is lifted", (press) => press.end()],
  [
    "is followed by a second one",
    (press) => press.down(touch([1, 2], [3, 4]), vi.fn()),
  ],
])("a finger that %s asks for nothing", (_, act) => {
  const press = new MenuPress();
  const tell = vi.fn();
  press.down(touch([50, 60]), tell);
  act(press);
  vi.advanceTimersByTime(1000);
  expect(tell).not.toHaveBeenCalled();
  expect(press.isStill).toBe(false);
});

test("without a listener a finger moves things at once", () => {
  const press = new MenuPress();
  // Nor is anything held back before the first press
  expect([press.isOther, press.isStill]).toEqual([false, false]);
  press.down(touch([50, 60]), undefined);
  expect(press.isStill).toBe(false);
});

test("the browser's menu opens where the application listens to none; else the application is told instead", () => {
  const press = new MenuPress();
  press.down(mouse(2), undefined);
  expect(press.isOther).toBe(true);
  const left = mouse(2);
  press.menu(left, undefined);
  expect(left.defaultPrevented).toBe(false);
  // As a Mac does with Ctrl
  press.down(mouse(0), undefined);
  press.menu(mouse(0), undefined);
  expect(press.isOther).toBe(true);
  const tell = vi.fn();
  const kept = mouse(2);
  press.menu(kept, tell);
  expect(kept.defaultPrevented).toBe(true);
  expect(tell.mock.calls).toEqual([[{ x: 50, y: 60 }]]);
  press.down(mouse(0), tell);
  expect(press.isOther).toBe(false);
});

test("where the browser asks for its menu before the half second is over, the application is told once", () => {
  const press = new MenuPress();
  const tell = vi.fn();
  press.down(touch([50, 60]), tell);
  vi.advanceTimersByTime(300);
  press.menu(touch([50, 60]), tell);
  vi.advanceTimersByTime(1000);
  expect(tell.mock.calls).toEqual([[{ x: 50, y: 60 }]]);
});

test("a node, an edge and the rest each have what the application listens to for them", () => {
  const node = { id: "a", label: "a" };
  const edge = { source: "a", target: "a" };
  const tells = { node: vi.fn(), edge: vi.fn(), background: vi.fn() };
  menuOf({ node }, tells)!(at);
  menuOf({ edge }, tells)!(at);
  menuOf({}, tells)!(at);
  expect(tells.node.mock.calls).toEqual([[node, at]]);
  expect(tells.edge.mock.calls).toEqual([[edge, at]]);
  expect(tells.background.mock.calls).toEqual([[at]]);
  const beside = { edge, isBeside: true };
  menuOf(beside, { ...tells, edge: undefined })!(at);
  expect(tells.background).toHaveBeenCalledTimes(2);
  menuOf(beside, tells)!(at);
  expect(tells.edge).toHaveBeenCalledTimes(2);
  expect(menuOf({ edge }, { ...tells, edge: undefined })).toBeUndefined();
  const none = { node: undefined, edge: undefined, background: undefined };
  expect([{ node }, { edge }, {}].map((on) => menuOf(on, none))).toEqual([
    undefined,
    undefined,
    undefined,
  ]);
});

test("on a line beside a dot a finger asks for the dot's menu, in the middle of the line for the line's, and for the other's where that has none, but for none once the line has gone", () => {
  const under = {
    node: { id: "a", label: "a" },
    isBeside: true,
  };
  const edge = { source: "a", target: "b" };
  const heard: string[] = [];
  const all = {
    node: () => void heard.push("node"),
    edge: () => void heard.push("edge"),
    background: () => void heard.push("background"),
  };
  const ask = (isMiddle: boolean, menus = {}) => {
    const tell = (line: NonNullable<Under["line"]>) =>
      menuOf({ ...under, line }, { ...all, ...menus })?.(at);
    tell({ edge, isMiddle });
    heard.push("gone:");
    // The line goes before the finger has stayed long enough
    tell({ edge: undefined, isMiddle });
    return heard.splice(0).join(" ").trim();
  };
  expect([ask(false), ask(true)]).toEqual(["node gone: node", "edge gone:"]);
  expect(ask(false, { node: undefined })).toBe("edge gone:");
  expect(ask(true, { edge: undefined })).toBe("node gone: node");
  const none = { node: undefined, edge: undefined };
  expect(ask(true, none)).toBe("background gone: background");
});

test.each([
  ["after the point", 100, 50, 400, 100],
  ["after the point with just the room for it", 350, 50, 400, 350],
  ["before it at the end", 380, 50, 400, 330],
  ["before it with just the room for it", 300, 300, 400, 0],
  ["where it fits, larger than either side", 200, 300, 400, 100],
  ["from the start, larger than all", 200, 500, 400, 0],
  ["inside for a point beyond", 450, 50, 400, 350],
  ["inside for a point before", -20, 50, 400, 0],
])("a menu begins %s", (_, point, size, side, expected) => {
  expect(placeIn(point, size, side)).toBe(expected);
});
