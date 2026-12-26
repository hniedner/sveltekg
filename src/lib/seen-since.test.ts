// From when on a key counts for what has got the focus. With real drawings nobody can tell in jsdom.
import { afterEach, expect, test, vi } from "vitest";
import { lend } from "./focus.ts";
import { freshOnly, Seen } from "./press-list.ts";

afterEach(() => vi.restoreAllMocks());

/** A drawing whose browser is done with what it was ordered when it is told so */
function drawing() {
  const view = document.createElement("div");
  view.className = "skg";
  const inner = view.appendChild(document.createElement("div"));
  const canvas = view.appendChild(document.createElement("canvas"));
  view.append(document.createElement("canvas"));
  const state = { isDone: false, isLost: false, fences: 0, flushed: 0 };
  const gl = {
    ...{ SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3 },
    fenceSync: () => ({ number: (state.fences += 1) }),
    flush: () => (state.flushed += 1),
    isContextLost: () => state.isLost,
    getSyncParameter: () => (state.isDone ? 3 : 4),
  };
  canvas.getContext = ((kind: string) =>
    kind === "webgl2" ? gl : null) as unknown as typeof canvas.getContext;
  return { inner, state };
}
const frames = async (count: number) => {
  for (let i = 0; i < count; i += 1)
    await new Promise((done) => requestAnimationFrame(done));
};

test.each(["isDone", "isLost"] as const)(
  "a change counts as seen only once the drawings beside it have caught up, twice, or are gone: %s",
  async (how) => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const { inner, state } = drawing();
    const seen = new Seen();
    expect(seen.since).toBe(-Infinity);
    seen.changed(inner);
    await frames(8);
    // What is not sent off may never be done
    expect([seen.since, state.fences, state.flushed]).toEqual([Infinity, 1, 1]);
    const before = performance.now();
    state[how] = true;
    await frames(5);
    expect(state.fences).toBe(2);
    expect(seen.since).toBeGreaterThanOrEqual(before);
    expect(seen.since).toBeLessThanOrEqual(performance.now());
  },
);

test("of two changes the later one counts", async () => {
  const seen = new Seen();
  const element = document.createElement("div");
  seen.changed(element);
  await frames(3);
  seen.changed(element);
  await frames(2);
  expect(seen.since).toBe(Infinity);
  await frames(4);
  expect(seen.since).toBeLessThan(Infinity);
});

test("Space that was pressed too soon does nothing either when it is let go later, and one that is only let go is not stopped", async () => {
  const seen = new Seen();
  const list = document.createElement("div");
  freshOnly(seen)(list);
  const goesOn = (type: string, when = performance.now()) => {
    const event = new KeyboardEvent(type, { key: " ", cancelable: true });
    Object.defineProperty(event, "timeStamp", { value: when });
    return list.dispatchEvent(event);
  };
  expect(goesOn("keyup")).toBe(true);
  seen.changed(list);
  expect(goesOn("keydown")).toBe(false);
  await frames(6);
  expect(goesOn("keyup")).toBe(false);
  expect([goesOn("keydown"), goesOn("keyup")]).toEqual([true, true]);
});

test.each([
  ["none", null],
  ["its own", "-1"],
])(
  "an element with %s keeps its place among the stops, also when it is lent the focus twice",
  (_, index) => {
    const element = document.body.appendChild(document.createElement("div"));
    if (index !== null) element.setAttribute("tabindex", index);
    lend(element);
    lend(element);
    expect(document.activeElement).toBe(element);
    element.blur();
    expect(element.getAttribute("tabindex")).toBe(index);
    element.remove();
  },
);
