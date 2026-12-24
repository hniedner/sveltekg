// Fingers on a drawing. Not every engine has touch events to make on a desktop, so they are plain ones with the fields
// of those, beside the pointer events a browser sends with them.
import type { Locator } from "@playwright/test";
import type { Spot } from "./page.ts";

export type Phase = "start" | "move" | "end" | "cancel";

// The fingers that are down, in the drawing's pixels, the one the event is about and how many it is about. Answers whether the browser's own
// action for the touch event, scrolling among them, was prevented
export const finger = (
  drawing: Locator,
  kind: Phase,
  down: Spot[],
  of: Spot = down.at(-1)!,
  count = 1,
  pointerType = "touch",
) =>
  drawing.evaluate(
    (element, { kind, down, of, count, pointerType }) => {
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
          pointerType,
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
      const changedTouches =
        count > 1
          ? touches.slice(-count)
          : [{ identifier: 0, target, ...at(of) }];
      Object.assign(event, {
        touches,
        targetTouches: touches,
        changedTouches,
      });
      return !target.dispatchEvent(event);
    },
    { kind, down, of, count, pointerType },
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

// A pen on a tablet, whose browser sends a finger's events after its own. Answers as `finger`
export const tabletPen = (drawing: Locator, kind: Phase, at: Spot) =>
  finger(
    drawing,
    kind,
    kind === "start" || kind === "move" ? [at] : [],
    at,
    1,
    "pen",
  );

// A pen whose browser sends its own events alone
export const pen = (drawing: Locator, kind: "down" | "move" | "up", at: Spot) =>
  drawing.evaluate(
    (element, { kind, at }) => {
      const { left, top } = element.getBoundingClientRect();
      element.querySelector(".sigma-mouse")!.dispatchEvent(
        new PointerEvent(`pointer${kind}`, {
          clientX: left + at.x,
          clientY: top + at.y,
          pointerType: "pen",
          pointerId: 20,
          isPrimary: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    },
    { kind, at },
  );

/** A pen over the drawing, which does not touch it */
export const penOver = (drawing: Locator, at: Spot) =>
  drawing.evaluate((element, { x, y }) => {
    const { left, top } = element.getBoundingClientRect();
    element.querySelector(".sigma-mouse")!.dispatchEvent(
      new PointerEvent("pointermove", {
        clientX: left + x,
        clientY: top + y,
        pointerType: "pen",
        pointerId: 20,
        isPrimary: true,
        bubbles: true,
      }),
    );
  }, at);

// A pen, which has no touch events, as the browser that scrolls by it tells: it takes the pen after a few pixels
export const penScrolls = (drawing: Locator, from: Spot) =>
  drawing.evaluate((element, { x, y }) => {
    const { left, top } = element.getBoundingClientRect();
    const target = element.querySelector(".sigma-mouse")!;
    ["down", "move", "move", "cancel"].forEach((kind, step) =>
      target.dispatchEvent(
        new PointerEvent(`pointer${kind}`, {
          clientX: left + x,
          clientY: top + y - 4 * step,
          pointerType: "pen",
          pointerId: 20,
          isPrimary: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
  }, from);
