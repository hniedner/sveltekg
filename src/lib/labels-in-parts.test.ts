// The names of a large graph take longer to choose than a frame may: that is done in parts, between which the graph is
// drawn with the names that it had. The clock here goes on by a second each time it is read, so a part is as short as can
// be, and the tests do not depend on how fast the machine is.
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { stage, withFonts } from "../../test/label-stage.ts";

const MANY = 160;
const FEW = 60;
const COLUMNS = 8;
// Pixels to a unit where all are still in view
const CLOSE = 3;

// In rows that are so close that each name takes the room of others
const label = (i: number) => `Name of ${i}`;
const crowd = (size: number, name = label) => ({
  nodes: Array.from({ length: size }, (_, i) => ({
    id: `n${i}`,
    label: name(i),
  })),
  edges: [],
});
const placesOf = (size: number) =>
  new Map(
    Array.from({ length: size }, (_, i) => [
      `n${i}`,
      { x: 30 * (i % COLUMNS), y: -12 * Math.floor(i / COLUMNS) },
    ]),
  );
const NEW = (i: number) => `New ${i}`;

const large = () => stage(crowd(MANY), placesOf(MANY));

withFonts();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => (now += 1000));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// More than any of this takes
const ENDLESS = 20_000;
const isGoingOn = (parts: number) => parts < ENDLESS && vi.getTimerCount() > 0;

// As the page goes on, until nothing is left to do, and `draw` is called after each part. Answers with how many parts
// that took
function goOn(draw?: () => unknown): number {
  let parts = 0;
  for (; isGoingOn(parts); parts += 1) {
    vi.runOnlyPendingTimers();
    draw?.();
  }
  return parts;
}

// What a drawing has that finds all of its names at once
const atOnce = (of: ReturnType<typeof large>) => of.it.forPicture(of.texts);

test("the first names of a large graph are there with the first drawing", () => {
  const { texts } = large();
  expect(texts().length).toBeGreaterThan(5);
  expect(vi.getTimerCount()).toBe(0);
});

test("names that are chosen anew show once all are found, and until then those before stay, but for nodes that are called otherwise", () => {
  const { texts, show, redraw } = large();
  const before = texts();
  const isOdd = (i: number) => i % 2 === 1;
  show(crowd(MANY, (i) => (isOdd(i) ? NEW(i) : label(i))));
  const kept = before.filter((text) => !isOdd(Number(/\d+/.exec(text)![0])));
  expect(texts()).toEqual(kept);
  vi.runOnlyPendingTimers();
  expect(texts()).toEqual(kept);
  show(crowd(MANY, NEW));
  // An old name may be one that is not to be read any more
  expect(texts()).toEqual([]);
  vi.runOnlyPendingTimers();
  expect(redraw).not.toHaveBeenCalled();

  expect(goOn()).toBeGreaterThan(20);
  expect(redraw).toHaveBeenCalledTimes(1);
  const other = large();
  other.show(crowd(MANY, NEW));
  expect(texts()).toEqual(atOnce(other));
  expect(texts()[0]).toMatch(/^New/);
});

test("in a small graph all is done with the next drawing", () => {
  const { texts, show } = stage(crowd(FEW), placesOf(FEW));
  texts();
  show(crowd(FEW, NEW));
  expect(texts()[0]).toMatch(/^New/);
  expect(vi.getTimerCount()).toBe(0);
});

test("in a graph of exactly 150 nodes too all is done with the next drawing", () => {
  const { texts, show } = stage(crowd(150), placesOf(150));
  texts();
  show(crowd(150, NEW));
  expect(texts()[0]).toMatch(/^New/);
  expect(vi.getTimerCount()).toBe(0);
});

test("asking how far names reach in a large graph looks for none: it tells of those that are chosen by now", () => {
  const { it, keys, texts, zoomTo } = large();
  texts();
  const all = keys(...crowd(MANY).nodes.map(({ id }) => id));
  const closer = () => it.reach(all, CLOSE, 1 / CLOSE).length;
  const byNow = closer();
  // Even where the machine is so fast that a part would find all of them
  vi.spyOn(performance, "now").mockReturnValue(0);
  expect(closer()).toBe(byNow);
  zoomTo(CLOSE);
  texts();
  goOn();
  expect(closer()).toBeGreaterThan(byNow);
});

test("a view that comes closer keeps its names until it has more", () => {
  const it = large();
  const before = it.texts();
  it.zoomTo(CLOSE);
  expect(it.texts()).toEqual(before);
  goOn();
  const other = large();
  other.texts();
  other.zoomTo(CLOSE);
  expect(it.texts()).toEqual(atOnce(other));
  expect(it.texts().length).toBeGreaterThan(before.length);
});

test("a view that comes closer while names are chosen has those of the closer view at the end", () => {
  const it = large();
  it.texts();
  it.show(crowd(MANY, NEW));
  it.texts();
  it.zoomTo(CLOSE);
  it.texts();
  goOn();
  const other = large();
  other.show(crowd(MANY, NEW));
  other.zoomTo(CLOSE);
  expect(it.texts()).toEqual(other.texts());
  expect(vi.getTimerCount()).toBe(0);
});

test("a choice that is on its way starts again when the graph changes once more", () => {
  const { texts, show } = large();
  texts();
  show(crowd(MANY, NEW));
  texts();
  vi.runOnlyPendingTimers();
  show(crowd(MANY, (i) => `Last ${i}`));
  texts();
  goOn();
  expect(texts()[0]).toMatch(/^Last/);
  expect(texts().filter((text) => !text.startsWith("Last"))).toEqual([]);
});

test("a choice that is on its way starts again in another window", () => {
  const it = large();
  it.texts();
  it.show(crowd(MANY, NEW));
  it.texts();
  it.enlarge(3);
  it.texts();
  goOn();
  const other = large();
  other.texts();
  other.show(crowd(MANY, NEW));
  other.enlarge(3);
  expect(it.texts()).toEqual(atOnce(other));
});

test("a picture has all of its names, also while they are chosen anew", () => {
  const it = large();
  it.texts();
  it.show(crowd(MANY, NEW));
  it.texts();
  expect(atOnce(it)[0]).toMatch(/^New/);
});

test("after a picture of another size the choice that was on its way goes on", () => {
  const it = large();
  it.texts();
  it.show(crowd(MANY, NEW));
  it.texts();
  const back = it.it.keep();
  it.enlarge(3);
  expect(atOnce(it)[0]).toMatch(/^New/);
  it.enlarge(1 / 3);
  back();
  expect(it.texts()).toEqual([]);
  goOn();
  expect(it.texts()[0]).toMatch(/^New/);
});

test("a graph that is laid out anew has its names with its first drawing", () => {
  const { it, texts, show } = large();
  texts();
  show(crowd(MANY, NEW));
  it.moved({ arrived: true, anew: true });
  it.ends(1);
  expect(texts()[0]).toMatch(/^New/);
});

test("a drawing that is taken away does nothing more", () => {
  const { it, texts, redraw } = large();
  texts();
  it.changed();
  texts();
  it.destroy();
  expect(vi.getTimerCount()).toBe(0);
  expect(redraw).not.toHaveBeenCalled();
});

test("drawings in between do not have the choice begin again", () => {
  const changed = () => {
    const it = large();
    it.texts();
    it.show(crowd(MANY, NEW));
    it.texts();
    return it;
  };
  const still = changed();
  const parts = goOn();
  const drawn = changed();
  expect(goOn(drawn.texts)).toBe(parts);
  expect(drawn.texts()).toEqual(still.texts());
});

test("no name is lost where a view that came closer is drawn, or a picture taken, while more names are looked for", () => {
  const [drawn, pictured, other] = [large(), large(), large()].map((it) => {
    it.texts();
    it.zoomTo(CLOSE);
    return it;
  });
  drawn.texts();
  const parts = goOn(drawn.texts);
  expect(drawn.texts()).toEqual(atOnce(other));

  pictured.texts();
  for (let i = 0; i < parts; i += 1) vi.runOnlyPendingTimers();
  const back = pictured.it.keep();
  pictured.enlarge(3);
  atOnce(pictured);
  pictured.enlarge(1 / 3);
  back();
  pictured.texts();
  goOn();
  expect(pictured.texts()).toEqual(atOnce(other));
});

test("for the same graph the names stay as they are, and none is looked for again", () => {
  const { it, texts, show } = large();
  const before = texts();
  it.changed();
  expect(texts()).toEqual(before);
  const compared = goOn();
  expect(texts()).toEqual(before);
  show(crowd(MANY, NEW));
  texts();
  expect(goOn()).toBeGreaterThan(3 * compared);
});

test("the first names of a large graph are there with the first drawing also where a font has loaded before", () => {
  const { texts } = large();
  document.fonts.dispatchEvent(new Event("loadingdone"));
  expect(texts().length).toBeGreaterThan(5);
});

test("a font that has loaded has the names chosen anew, also where each word is as wide as before", () => {
  const { it, texts } = large();
  const before = texts();
  it.changed();
  texts();
  const compared = goOn();
  document.fonts.dispatchEvent(new Event("loadingdone"));
  expect(texts()).toEqual(before);
  expect(goOn()).toBeGreaterThan(3 * compared);
});

test("no name is lost where they are to be chosen again while more are looked for in a closer view", () => {
  const [it, other] = [large(), large()];
  it.texts();
  it.zoomTo(CLOSE);
  it.texts();
  for (let i = 0; i < 40; i += 1) vi.runOnlyPendingTimers();
  expect(vi.getTimerCount()).toBe(1);
  it.it.changed();
  it.texts();
  goOn();
  other.texts();
  other.zoomTo(CLOSE);
  expect(it.texts()).toEqual(atOnce(other));
});

test("nodes that have settled have their names with the first drawing at rest", () => {
  const { it, texts, show } = large();
  texts();
  it.moved({ arrived: false, settling: true });
  show(crowd(MANY, NEW));
  expect(texts()).toEqual([]);
  it.arrive(true);
  expect(texts()[0]).toMatch(/^New/);
});
