// Which touches are a pen's, whose browser has told of it already. In the drawing: site/browser/gestures-pen.spec.ts
import { expect, test, vi } from "vitest";
import { PenTouches } from "./pen-touches.ts";

const AT = { clientX: 30, clientY: 40 };
const FAR = { clientX: 90, clientY: 40 };
const down = (pointerType: string, at = AT) =>
  ({ pointerType, ...at }) as unknown as PointerEvent;
const touch = (...spots: (typeof AT)[]) =>
  ({ changedTouches: spots }) as unknown as TouchEvent;

function pens() {
  const letGo = vi.fn();
  const it = new PenTouches(letGo);
  return { it, times: () => letGo.mock.calls.length };
}

test("the touch that comes where a pen has just come down is the pen's, once", () => {
  const { it, times } = pens();
  it.down(down("pen"));
  it.touch(touch(AT));
  expect(times()).toBe(1);
  it.touch(touch(AT));
  expect(times()).toBe(1);
});

test.each([
  [1.9, 1],
  [2, 0],
])(
  "a touch %d pixels from the pen is the pen's %i times: a browser may round the place",
  (by, count) => {
    const { it, times } = pens();
    it.down(down("pen"));
    it.touch(touch({ ...AT, clientX: AT.clientX + by }));
    expect(times()).toBe(count);
  },
);

test("a browser may tell of the pen and a finger beside it together", () => {
  const { it, times } = pens();
  it.down(down("pen"));
  it.down(down("touch", FAR));
  it.touch(touch(FAR, AT));
  expect(times()).toBe(1);
});

test.each<[string, (it: PenTouches) => void]>([
  ["elsewhere", (it) => (it.down(down("pen")), it.touch(touch(FAR)))],
  [
    "where a pen was that is lifted",
    (it) => (it.down(down("pen")), it.up(), it.touch(touch(AT))),
  ],
  [
    "after its own event",
    (it) => (it.down(down("touch")), it.touch(touch(AT))),
  ],
])("a finger that comes down %s is none", (_, act) => {
  const { it, times } = pens();
  act(it);
  expect(times()).toBe(0);
});
