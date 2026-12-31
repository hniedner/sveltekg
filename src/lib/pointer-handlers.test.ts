// The application's listeners as they are by the time of a click: without one nothing happens.
import { expect, test } from "vitest";
import { handlersOf } from "./pointer.ts";

test("a click on a line that nobody listens to does nothing", () => {
  const handlers = handlersOf(
    () => ({}) as ReturnType<Parameters<typeof handlersOf>[0]>,
  );
  const edge = { source: "a", target: "b" };
  expect(() => handlers.edge!(edge, { additive: false })).not.toThrow();
});
