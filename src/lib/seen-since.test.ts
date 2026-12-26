// From when on a key counts for what has got the focus. With real drawings nobody can tell in jsdom.
import { afterEach, expect, test, vi } from "vitest";
import { lend } from "./focus.ts";
import { freshOnly, Meaning, Seen } from "./press-list.ts";

afterEach(() => vi.restoreAllMocks());

const frames = async (count: number) => {
  for (let i = 0; i < count; i += 1)
    await new Promise((done) => requestAnimationFrame(done));
};

test("a change counts as seen with the frame after next, and asks no canvas beside it for anything", async () => {
  const asked = vi.spyOn(HTMLCanvasElement.prototype, "getContext");
  const view = document.createElement("div");
  view.className = "skg";
  view.append(document.createElement("canvas"));
  document.body.append(view);
  const seen = new Seen();
  expect(seen.since).toBe(-Infinity);
  const before = performance.now();
  seen.changed();
  expect(seen.since).toBe(Infinity);
  await frames(3);
  expect(seen.since).toBeGreaterThanOrEqual(before);
  expect(seen.since).toBeLessThanOrEqual(performance.now());
  expect(asked).not.toHaveBeenCalled();
  view.remove();
});

test("of two changes the later one counts", async () => {
  const seen = new Seen();
  seen.changed();
  await frames(1);
  seen.changed();
  await frames(1);
  expect(seen.since).toBe(Infinity);
  await frames(3);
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
  seen.changed();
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

const at = (when: number) => {
  const event = new Event("keydown");
  Object.defineProperty(event, "timeStamp", { value: when });
  return event;
};

test("where the node goes while the focus is elsewhere, keys count until the focus is back, and at once for one that was pressed on", async () => {
  const meaning = new Meaning();
  meaning.gone(false);
  meaning.hear(at(performance.now()));
  expect(meaning.isMeant).toBe(true);
  meaning.arrive();
  expect(meaning.isMeant).toBe(false);
  await frames(3);
  meaning.hear(at(performance.now() + 600));
  expect(meaning.isMeant).toBe(true);
  meaning.gone(false);
  meaning.choose();
  meaning.arrive();
  meaning.hear(at(performance.now()));
  expect(meaning.isMeant).toBe(true);
});
