// Where the pointer is in an element that the page shows at another scale. In browsers: site/browser/placed.spec.ts
import { expect, test } from "vitest";
import { mendPlaces, scaleOf } from "./scaled.ts";

function element(shown: [number, number], own: [number, number]) {
  const it = document.createElement("div");
  it.getBoundingClientRect = () => new DOMRect(5, 6, ...shown);
  Object.defineProperties(it, {
    offsetWidth: { value: own[0] },
    offsetHeight: { value: own[1] },
  });
  return it;
}

test("the scale is what is seen to what the element has, and 1 where it has nothing", () => {
  expect(scaleOf(element([300, 100], [200, 200]))).toEqual({ x: 1.5, y: 0.5 });
  expect(scaleOf(element([0, 0], [0, 0]))).toEqual({ x: 1, y: 1 });
});

test("the drawing library hears of each place in the element's own pixels, before it reads it", () => {
  const captor = () => {
    const listeners = new Map<string, ((event: never) => void)[]>();
    return {
      prependListener: (name: string, listener: (event: never) => void) =>
        listeners.set(name, [listener, ...(listeners.get(name) ?? [])]),
      tell: (name: string, event: object) =>
        listeners.get(name)?.forEach((listener) => listener(event as never)),
    };
  };
  const [mouse, fingers] = [captor(), captor()];
  mendPlaces({
    getContainer: () => element([300, 100], [200, 200]),
    getMouseCaptor: () => mouse,
    getTouchCaptor: () => fingers,
  });
  const at = { x: 30, y: 40 };
  mouse.tell("mousedown", at);
  expect(at).toEqual({ x: 20, y: 80 });
  const touch = {
    touches: [{ x: 3, y: 1 }],
    previousTouches: [{ x: 6, y: 2 }],
  };
  fingers.tell("tap", touch);
  expect(touch).toEqual({
    touches: [{ x: 2, y: 2 }],
    previousTouches: [{ x: 4, y: 4 }],
  });
});
