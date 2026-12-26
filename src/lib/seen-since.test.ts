// From when on a key counts for what has got the focus. With real drawings nobody can tell in jsdom.
import { afterEach, expect, test, vi } from "vitest";
import { Seen } from "./press-list.ts";

afterEach(() => vi.restoreAllMocks());

/** A drawing whose browser is done with what it was ordered when it is told so */
function drawing() {
  const view = document.createElement("div");
  view.className = "skg";
  const inner = view.appendChild(document.createElement("div"));
  const canvas = view.appendChild(document.createElement("canvas"));
  view.append(document.createElement("canvas"));
  const state = { isDone: false, isLost: false, fences: 0 };
  const gl = {
    ...{ SYNC_GPU_COMMANDS_COMPLETE: 1, SYNC_STATUS: 2, SIGNALED: 3 },
    fenceSync: () => ({ number: (state.fences += 1) }),
    flush: () => undefined,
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
    expect([seen.since, state.fences]).toEqual([Infinity, 1]);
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
