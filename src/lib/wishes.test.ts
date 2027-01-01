// What is asked for while a picture is there that is replaced before anybody has looked at it.
import { expect, test } from "vitest";
import { NO_WISH } from "./present.ts";
import { after, Wishes } from "./wishes.ts";

test("what was asked for before the graph is shown whole comes after that, unless the whole was asked for since", () => {
  const before = { ...NO_WISH, to: "a", zoom: 1 };
  expect(after(before, NO_WISH)).toEqual(before);
  expect(after(before, { ...NO_WISH, to: "b", zoom: 1 })).toEqual({
    ...NO_WISH,
    to: "b",
    zoom: 2,
  });
  const whole = { ...NO_WISH, whole: true };
  expect(after(before, whole)).toEqual(whole);
  const anew = { ...NO_WISH, anew: true };
  expect(after(before, anew)).toEqual(anew);
});

const SHOWN = { data: { nodes: [], edges: [] }, positions: new Map() };

// Takes what is asked for and says that it was done in this picture, where nobody could look at it unless `isSeen`
function done(wishes: Wishes, picture: number | undefined, isSeen = false) {
  const now = { ...wishes.take(), still: false };
  const awaited = picture === undefined ? ("anew" as const) : undefined;
  const stage = {
    drawing: { zoom: () => undefined },
    positions: { awaited, layout: picture ?? 0, moving: undefined },
    drew: () => isSeen,
  };
  return { now, isAgain: wishes.did(stage, now, SHOWN) };
}
const NONE = { ...NO_WISH, still: false };
const NODES = ["a", "b"].map((id) => ({ id, label: id }));
const visible = () => ({ nodes: NODES, edges: [] });

test("what is asked for is taken once", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  expect(done(wishes, 1).now).toEqual({ ...NONE, to: "a", zoom: 1 });
  expect(done(wishes, 1).now).toEqual(NONE);
});

test("what was done where nobody could see it is done once more after the whole, with what is asked for since", () => {
  const wishes = new Wishes();
  wishes.ask({ anew: true, to: "a", zoom: 1 });
  done(wishes, 1);
  wishes.ask({ to: "b" });
  done(wishes, 1);
  wishes.ask({ zoom: 1 });
  expect(wishes.seen(true, visible)).toBe(true);
  const again = { ...NONE, whole: true, isAgain: true, to: "b", zoom: 2 };
  expect(done(wishes, 2, true)).toEqual({ now: again, isAgain: false });
  expect(wishes.seen(true, visible)).toBe(true);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("what was done where it could be seen is not done again", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a", zoom: 1 });
  done(wishes, 1, true);
  expect(wishes.seen(false, visible)).toBe(false);
  wishes.seen(true, visible);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("a picture takes the place of one that nobody has seen: what was done in that is asked for again, unless something else is", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a", zoom: 1 });
  done(wishes, undefined);
  done(wishes, undefined);
  expect(done(wishes, 4, true).isAgain).toBe(true);
  const again = { now: { ...NONE, to: "a", zoom: 1 }, isAgain: false };
  expect(done(wishes, 4, true)).toEqual(again);
  wishes.ask({ to: "a" });
  done(wishes, undefined);
  wishes.ask({ to: "b" });
  expect(done(wishes, 5, true).isAgain).toBe(false);
});

test("the size comes to rest as it was: what is owed is settled with the next look at it", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(wishes.seen(false, visible)).toBe(true);
  expect(done(wishes, 1, true)).toEqual({ now: NONE, isAgain: false });
  expect(wishes.seen(false, visible)).toBe(false);
});

test("for another drawing a flight is kept and zooms are not, nor what was done in the last one", () => {
  const wishes = new Wishes();
  wishes.ask({ zoom: 3 });
  done(wishes, 1);
  wishes.ask({ to: "a", zoom: 1 });
  wishes.begin();
  expect(done(wishes, 1, true).now).toEqual({ ...NONE, to: "a" });
  wishes.seen(true, visible);
  expect(wishes.zoom).toBe(0);
});

test("what was done out of sight is not done again with a later change of the same picture, seen by then", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(done(wishes, 1, true).isAgain).toBe(false);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("what is owed is asked for again once: another size after that has nothing left to do", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(wishes.seen(true, visible)).toBe(true);
  expect(wishes.take()).toEqual({
    ...NO_WISH,
    ...{ to: "a", whole: true, isAgain: true },
  });
  expect(wishes.seen(false, visible)).toBe(false);
});

test("another drawing owes nothing of what was done out of sight in the last one", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  done(wishes, 1);
  wishes.begin();
  expect(wishes.seen(false, visible)).toBe(false);
  expect(wishes.take()).toEqual(NO_WISH);
});
