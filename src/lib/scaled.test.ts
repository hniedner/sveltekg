// Where the pointer is in an element that the page shows at another scale. In browsers: site/browser/placed.spec.ts
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mendPlaces, scaleOf } from "./scaled.ts";

// What the browser says of each
const boxes = new Map<Element, DOMRect>();
beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return boxes.get(this) ?? new DOMRect();
    },
  );
});
afterEach(() => vi.restoreAllMocks());

function element(shown: [number, number], own: [number, number]) {
  const it = document.createElement("div");
  boxes.set(it, new DOMRect(5, 6, ...shown));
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

// As much of the library as takes a place: by its own way of asking where its element is
function library(shown: [number, number], own: [number, number]) {
  const layer = document.body.appendChild(element(shown, own));
  // The drawing library's own events, by their names
  const fingers = new Map<string, (event: Record<string, object[]>) => void>();
  let kill = () => {};
  mendPlaces({
    getMouseCaptor: () => ({ container: layer }),
    getTouchCaptor: () => ({
      prependListener: (name, listener) => fingers.set(name, listener as never),
    }),
    on: (name, listener) => name === "kill" && (kill = listener),
  });
  const place = ({ clientX, clientY }: MouseEventInit) => {
    const { left, top } = layer.getBoundingClientRect();
    return { x: clientX! - left, y: clientY! - top };
  };
  return {
    kill: () => kill(),
    press: (at: MouseEventInit, type = "pointerdown") => {
      layer.dispatchEvent(new MouseEvent(type, at));
      return place(at);
    },
    // A finger that is lifted is none of those that are down
    finger: (type: string, at: MouseEventInit, list: string) => {
      const event = Object.assign(new Event(type), {
        touches: [],
        [list]: [at],
      });
      layer.dispatchEvent(event);
      return place(at);
    },
    touch: (name: string, down: MouseEventInit[], before: MouseEventInit[]) => {
      const event = Object.assign(new Event("touchmove"), { touches: down });
      layer.dispatchEvent(event);
      const told = {
        touches: down.map(place),
        previousTouches: before.map(place),
      };
      fingers.get(name)?.(told);
      return told;
    },
  };
}

test.each([
  "pointerdown",
  "pointermove",
  "pointerup",
  "pointercancel",
  "pointerenter",
  "pointerleave",
  "wheel",
  "dblclick",
  "contextmenu",
])(
  "the drawing library finds the place of a %s in the element's own pixels, each time it asks",
  (type) => {
    // The element is at 5, 6
    const { press } = library([300, 100], [200, 200]);
    expect(press({ clientX: 35, clientY: 46 }, type)).toEqual({ x: 20, y: 80 });
    expect(press({ clientX: 5, clientY: 6 }, type)).toEqual({ x: 0, y: 0 });
  },
);

test.each([
  ["touchstart", "touches"],
  ["touchmove", "touches"],
  ["touchend", "changedTouches"],
  ["touchcancel", "changedTouches"],
])(
  "the drawing library finds the place of the finger of a %s in the element's own pixels",
  (type, list) => {
    const { finger } = library([300, 100], [200, 200]);
    const at = { clientX: 35, clientY: 46 };
    expect(finger(type, at, list)).toEqual({ x: 20, y: 80 });
  },
);

test.each(["touchdown", "touchmove", "touchup", "tap", "doubletap"])(
  "at a %s of the drawing library each of two fingers is where it is in the element, and was",
  (name) => {
    const { touch } = library([300, 100], [200, 200]);
    const [a, b] = [
      { clientX: 35, clientY: 46 },
      { clientX: 65, clientY: 26 },
    ];
    const [atA, atB] = [
      { x: 20, y: 80 },
      { x: 40, y: 40 },
    ];
    const { touches, previousTouches } = touch(name, [a, b], [b, a]);
    [...touches, ...previousTouches].forEach((place, i) => {
      const { x, y } = [atA, atB, atB, atA][i];
      expect(place.x).toBeCloseTo(x, 10);
      expect(place.y).toBeCloseTo(y, 10);
    });
  },
);

test("where nothing is scaled a place is what the library takes it for", () => {
  const { press } = library([300, 100], [300, 100]);
  expect(press({ clientX: 35, clientY: 46 })).toEqual({ x: 30, y: 40 });
});

test("once the drawing is gone the page is not listened to", () => {
  const { press, kill } = library([300, 100], [200, 200]);
  press({ clientX: 35, clientY: 46 });
  kill();
  // It keeps the place of the last event that it heard of
  expect(press({ clientX: 65, clientY: 46 })).toEqual({ x: 50, y: 80 });
});
