// Fingers on a drawing. Not every engine has touch events to make on a desktop, so they are plain ones with the fields
// of those, beside the pointer events a browser sends with them.
import type { Locator } from "@playwright/test";
import type { Spot } from "./page.ts";

export type Phase = "start" | "move" | "end" | "cancel";

// The fingers that are down, in the drawing's pixels, and the one the event is about. Answers whether the browser's own
// action for the touch event, scrolling among them, was prevented
export const finger = (
  drawing: Locator,
  kind: Phase,
  down: Spot[],
  of: Spot = down.at(-1)!,
) =>
  drawing.evaluate(
    (element, { kind, down, of }) => {
      const { left, top } = element.getBoundingClientRect();
      const target = element.querySelector(".sigma-mouse")!;
      const at = ({ x, y }: { x: number; y: number }) => ({
        clientX: left + x,
        clientY: top + y,
      });
      const name = {
        start: "down",
        move: "move",
        end: "up",
        cancel: "cancel",
      }[kind];
      target.dispatchEvent(
        new PointerEvent(`pointer${name}`, {
          ...at(of),
          pointerType: "touch",
          pointerId: 10 + Math.max(0, down.length - 1),
          isPrimary: down.length < 2,
          bubbles: true,
          cancelable: true,
        }),
      );
      const touches = down.map((one, identifier) => ({
        identifier,
        target,
        ...at(one),
      }));
      const event = new Event(`touch${kind}`, {
        bubbles: true,
        cancelable: true,
      });
      const changedTouches = [{ identifier: 0, target, ...at(of) }];
      Object.assign(event, {
        touches,
        targetTouches: touches,
        changedTouches,
      });
      return !target.dispatchEvent(event);
    },
    { kind, down, of },
  );

// Chromium's own fingers, which scroll the page as a hand's do: each step is where all of them are by then
export async function swipe(drawing: Locator, steps: Spot[][]) {
  const page = drawing.page();
  const { x, y } = (await drawing.boundingBox())!;
  const session = await page.context().newCDPSession(page);
  const send = (type: string, spots: Spot[]) =>
    session.send("Input.dispatchTouchEvent", {
      type: type as "touchStart",
      touchPoints: spots.map((spot, id) => ({
        x: x + spot.x,
        y: y + spot.y,
        id,
      })),
    });
  await send("touchStart", steps[0]);
  for (const step of steps.slice(1)) await send("touchMove", step);
  await send("touchEnd", []);
  await session.detach();
}
