// When a size of the view is at rest, and which one is another than what was made for it. What a drawing then does is in
// first-size.test.ts.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { UNSEEN } from "./layout/seen.ts";
import {
  framesOf,
  hearRatio,
  hearSizes,
  sizing,
  type Rested,
} from "./sizing.ts";

const told = new Set<() => void>();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly tell: () => void;
      constructor(tell: () => void) {
        this.tell = tell;
      }
      observe() {
        told.add(this.tell);
      }
      disconnect() {
        told.delete(this.tell);
      }
    },
  );
});
afterEach(() => {
  told.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function element(width = 1000, height = 600) {
  const size = { width, height };
  const it = document.createElement("div");
  Object.defineProperties(it, {
    clientWidth: { get: () => size.width },
    clientHeight: { get: () => size.height },
  });
  const resize = (to: number, down = size.height) => {
    Object.assign(size, { width: to, height: down });
    told.forEach((tell) => tell());
  };
  return { it, size, resize, rest: () => vi.advanceTimersByTime(1000) };
}

test("of several changes in a row each is told, and only the last one as at rest", () => {
  const { it, resize } = element();
  const heard = { each: vi.fn(), calm: vi.fn() };
  hearSizes([it], heard);
  for (const width of [900, 800, 700]) {
    resize(width);
    vi.advanceTimersByTime(16);
  }
  vi.advanceTimersByTime(1000);
  expect(heard.each).toHaveBeenCalledTimes(3);
  expect(heard.calm).toHaveBeenCalledTimes(1);
});

test("in a page whose frames take longer than a size is waited for, one on its way is not taken for one at rest", () => {
  let asked: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (next: () => void) =>
    asked.push(next),
  );
  const frame = () => {
    const now = asked;
    asked = [];
    now.forEach((next) => next());
  };
  vi.stubGlobal("cancelAnimationFrame", (id: number) =>
    asked.splice(id - 1, 1),
  );
  const { it, resize } = element();
  const heard = { calm: vi.fn() };
  hearSizes([it], heard);
  // The browser tells of a size in a frame, after what was asked for that frame has run
  for (const width of [900, 800, 700]) {
    vi.advanceTimersByTime(400);
    frame();
    resize(width);
  }
  expect(heard.calm).not.toHaveBeenCalled();
  vi.advanceTimersByTime(400);
  frame();
  frame();
  expect(heard.calm).toHaveBeenCalledTimes(1);
});

test("once it is ended nothing more is told, neither of a change that was waited for nor of one since", () => {
  const { it, resize, rest } = element();
  const heard = { each: vi.fn(), calm: vi.fn() };
  const end = hearSizes([it], heard);
  resize(900);
  end();
  resize(800);
  rest();
  expect(heard.each).toHaveBeenCalledTimes(1);
  expect(heard.calm).not.toHaveBeenCalled();
});

test("while an element is hidden no size is told, nor that one is at rest; shown again it is told of the one it has", () => {
  const { it, resize, rest } = element();
  const heard = { each: vi.fn(), calm: vi.fn() };
  hearSizes([it], heard);
  resize(0, 0);
  rest();
  expect(heard.each).not.toHaveBeenCalled();
  expect(heard.calm).not.toHaveBeenCalled();
  resize(1000, 600);
  rest();
  expect(heard.each).toHaveBeenCalledTimes(1);
  expect(heard.calm).toHaveBeenCalledTimes(1);
});

// Laid out while nothing was at rest yet, and at rest in another size
function laidOut(width: number, height: number) {
  const view = element(1000, 600);
  const heard: Rested[] = [];
  const size = sizing(view.it, (than) => heard.push(than));
  size.anew();
  view.resize(width, height);
  view.rest();
  return heard;
}

test.each([
  ["a tenth narrower is another one", 900, 600, true],
  ["a hundredth narrower is not", 990, 600, false],
  ["a tenth higher than it was is another one", 1000, 660, true],
  ["a hundredth higher is not", 1000, 606, false],
])("a size that is %s", (_, width, height, isLayout) => {
  expect(laidOut(width, height)).toEqual([{ isLayout, isDrawing: false }]);
});

test.each([
  ["no width", 0, 600],
  ["no height", 1000, 0],
])(
  "an element with %s has no size: the usual one stands for it, and it does not come to rest",
  (_, width, height) => {
    const view = element(width, height);
    const rested = vi.fn();
    const size = sizing(view.it, rested);
    expect(size.anew()).toEqual(UNSEEN.view);
    expect(size.grown()).toEqual(UNSEEN.view);
    view.resize(width, height);
    view.rest();
    expect(rested).not.toHaveBeenCalled();
  },
);

test("what was drawn while the graph was hidden is not looked at until the size is at rest again", () => {
  const view = element();
  const size = sizing(view.it, () => undefined);
  view.resize(1000);
  view.rest();
  expect(size.drew()).toBe(true);
  view.resize(0, 0);
  expect(size.drew()).toBe(false);
  view.resize(1000, 600);
  expect(size.drew()).toBe(false);
  view.rest();
  expect(size.drew()).toBe(true);
});

test("something drawn in another size meanwhile is heard of, though the size at rest is the one drawn in first", () => {
  const view = element();
  const heard: Rested[] = [];
  const size = sizing(view.it, (than) => heard.push(than));
  size.drew();
  view.resize(300);
  size.drew();
  view.resize(1000);
  view.rest();
  expect(heard).toEqual([{ isLayout: false, isDrawing: true }]);
});

// The queries of a screen's pixels: each tells when it comes to match, or ceases to
function screenOf(first: number) {
  const queries: { of: number; matches: boolean; it: EventTarget }[] = [];
  const asked: string[] = [];
  vi.stubGlobal("devicePixelRatio", first);
  vi.stubGlobal("matchMedia", (query: string) => {
    asked.push(query);
    const it = new EventTarget();
    const of = Number(/[\d.]+/.exec(query)![0]);
    queries.push({ of, matches: of === window.devicePixelRatio, it });
    return it;
  });
  /** The page is zoomed, or the window moved, of which the screen's queries tell */
  const show = (ratio: number) => {
    vi.stubGlobal("devicePixelRatio", ratio);
    for (const query of [...queries]) {
      if (query.matches === (query.of === ratio)) continue;
      query.matches = !query.matches;
      query.it.dispatchEvent(new Event("change"));
    }
  };
  return { asked, show };
}

test("another ratio of the screen's pixels is told once, by the window or by the screen itself, until that is ended", () => {
  const { asked, show } = screenOf(1);
  const changed = vi.fn();
  const end = hearRatio(changed);
  const resize = () => window.dispatchEvent(new Event("resize"));
  resize();
  expect(changed).not.toHaveBeenCalled();
  // The window alone
  vi.stubGlobal("devicePixelRatio", 1.25);
  resize();
  expect(changed).toHaveBeenCalledTimes(1);
  // The screen alone
  show(2);
  expect(changed).toHaveBeenCalledTimes(2);
  expect(asked).toEqual([1, 1.25, 2].map((of) => `(resolution: ${of}dppx)`));
  end();
  // Back to each that was asked for, and to another
  for (const ratio of [1, 1.25, 2, 3]) {
    show(ratio);
    resize();
  }
  expect(changed).toHaveBeenCalledTimes(2);
});

// The browser's frames, which come when the test has them come
function stubFrames() {
  const asked: (() => void)[] = [];
  vi.stubGlobal("requestAnimationFrame", (next: () => void) =>
    asked.push(next),
  );
  return () => asked.splice(0).forEach((next) => next());
}

test("a frame that is asked for while an element is hidden comes once, when it is shown", () => {
  const frame = stubFrames();
  const { it, resize } = element(0, 0);
  const next = vi.fn();
  framesOf(it).frame(next);
  // Still without a height
  resize(600, 0);
  frame();
  expect(next).not.toHaveBeenCalled();
  resize(600, 400);
  frame();
  expect(next).toHaveBeenCalledTimes(1);
  resize(800, 400);
  frame();
  expect(next).toHaveBeenCalledTimes(1);
});

// The browser tells of a size after what was asked for the frame has run
test("an element that is hidden in the very frame in which its size would be at rest does not come to rest", () => {
  const frame = stubFrames();
  const { it, size, resize } = element();
  const rested = vi.fn();
  sizing(it, rested).anew();
  resize(900);
  vi.advanceTimersByTime(1000);
  frame();
  // Not yet told of
  Object.assign(size, { width: 0, height: 0 });
  expect(frame).not.toThrow();
  expect(rested).not.toHaveBeenCalled();
});
