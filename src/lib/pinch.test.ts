// Two fingers on the drawing. The fake camera is a square of 400 px, whose middle is where the camera is, y upwards.
import { expect, test, vi } from "vitest";
import type { Place } from "./layout/place.ts";
import { pincher } from "./pinch.ts";

const SIDE = 400;

function stage() {
  let camera = { x: 0.5, y: 0.5, angle: 0, ratio: 1 };
  const graphAt = ({ x, y }: Place, { cameraState = camera } = {}) => ({
    x: cameraState.x + ((x - SIDE / 2) / SIDE) * cameraState.ratio,
    y: cameraState.y - ((y - SIDE / 2) / SIDE) * cameraState.ratio,
  });
  const pinch = pincher(
    {
      viewportToFramedGraph: graphAt,
      getCamera: () => ({
        getState: () => camera,
        setState: (state) => {
          camera = { ...camera, ...state };
        },
      }),
    },
    () => 0.25,
  );
  let last: Place[] = [];
  return {
    graphAt,
    camera: () => camera,
    /** Puts two fingers so far apart around a point, turned by an angle in degrees */
    fingers: (middle: Place, apart: number, angle = 0, prevented = false) => {
      const turned = (angle * Math.PI) / 180;
      const [x, y] = [Math.cos(turned), Math.sin(turned)].map(
        (part) => (part * apart) / 2,
      );
      const touches = [
        { x: middle.x - x, y: middle.y - y },
        { x: middle.x + x, y: middle.y + y },
      ];
      const preventSigmaDefault = vi.fn();
      pinch({
        touches,
        previousTouches: last,
        sigmaDefaultPrevented: prevented,
        preventSigmaDefault,
      });
      last = touches;
      return preventSigmaDefault;
    },
    one: (at: Place) => {
      const preventSigmaDefault = vi.fn();
      pinch({
        touches: [at],
        previousTouches: [at],
        sigmaDefaultPrevented: false,
        preventSigmaDefault,
      });
      return preventSigmaDefault;
    },
  };
}
const CORNER = { x: 330, y: 80 };

test("what is between the fingers stays there, however they turn, and the view does not turn", () => {
  const { graphAt, camera, fingers } = stage();
  fingers(CORNER, 100);
  const held = graphAt(CORNER);
  fingers(CORNER, 120, 15);
  fingers(CORNER, 200, 40);
  expect(camera().ratio).toBeCloseTo(0.5, 10);
  expect(camera().angle).toBe(0);
  expect(graphAt(CORNER).x).toBeCloseTo(held.x, 10);
  expect(graphAt(CORNER).y).toBeCloseTo(held.y, 10);
  // Fingers that go elsewhere take it along
  const elsewhere = { x: 100, y: 300 };
  fingers(elsewhere, 200, 10);
  expect(graphAt(elsewhere).x).toBeCloseTo(held.x, 10);
  expect(graphAt(elsewhere).y).toBeCloseTo(held.y, 10);
});

test.each([
  ["closer than it may", 100, 4000, 0.25],
  ["further than it may", 300, 1, 4],
  ["fingers on one spot", 100, 0, 4],
])("the view does not go %s", (_, from, to, ratio) => {
  const { graphAt, camera, fingers } = stage();
  fingers(CORNER, from);
  const held = graphAt(CORNER);
  fingers(CORNER, to);
  expect(camera().ratio).toBeCloseTo(ratio, 10);
  expect(graphAt(CORNER).x).toBeCloseTo(held.x, 10);
});

test("the drawing library leaves two fingers to it, and keeps one finger and a node that is dragged", () => {
  const { camera, fingers, one } = stage();
  expect(one(CORNER)).not.toHaveBeenCalled();
  // The first look at two fingers has none before it
  fingers(CORNER, 100);
  const before = camera();
  expect(fingers(CORNER, 150, 0, true)).not.toHaveBeenCalled();
  expect(camera()).toBe(before);
  expect(fingers(CORNER, 160)).toHaveBeenCalledOnce();
  expect(camera().ratio).toBeLessThan(1);
});
