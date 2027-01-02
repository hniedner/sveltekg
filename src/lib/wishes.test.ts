// What is asked for while a picture is there that is replaced before anybody has looked at it.
import { expect, test } from "vitest";
import { NO_WISH, type Wish } from "./present.ts";
import { Wishes } from "./wishes.ts";

const graphOf = (...ids: string[]) => ({
  nodes: ids.map((id) => ({ id, label: id })),
  edges: [],
});
const visible = () => graphOf("a", "b");
const SHOWN = { data: visible(), positions: new Map() };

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

test("what is asked for is taken once", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  expect(done(wishes, 1).now).toEqual({ ...NONE, to: "a", zoom: 1 });
  expect(done(wishes, 1).now).toEqual(NONE);
});

test("what was done where nobody could see it is done once more after the whole, with what is asked for since", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ anew: true });
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  done(wishes, 1);
  wishes.ask({ to: "b" });
  done(wishes, 1);
  wishes.ask({ zoom: 1 });
  expect(wishes.seen(true)).toBe(true);
  const again = { ...NONE, whole: true, isAgain: true, to: "b", zoom: 2 };
  expect(done(wishes, 2, true)).toEqual({ now: again, isAgain: false });
  expect(wishes.seen(true)).toBe(true);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("what was done where it could be seen is not done again", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  done(wishes, 1, true);
  expect(wishes.seen(false)).toBe(false);
  wishes.seen(true);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("a picture takes the place of one that nobody has seen: what was done in that is asked for again, unless something else is", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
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
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(wishes.seen(false)).toBe(true);
  expect(done(wishes, 1, true)).toEqual({ now: NONE, isAgain: false });
  expect(wishes.seen(false)).toBe(false);
});

test("for another drawing a flight is kept and zooms are not, nor what was done in the last one", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ zoom: 3 });
  done(wishes, 1);
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  wishes.begin();
  expect(done(wishes, 1, true).now).toEqual({ ...NONE, to: "a" });
  wishes.seen(true);
  expect(wishes.zoom).toBe(0);
});

test("what was done out of sight is not done again with a later change of the same picture, seen by then", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(done(wishes, 1, true).isAgain).toBe(false);
  expect(wishes.take()).toEqual(NO_WISH);
});

test("what is owed is asked for again once: another size after that has nothing left to do", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  done(wishes, 1);
  expect(wishes.seen(true)).toBe(true);
  expect(wishes.take()).toEqual({
    ...NO_WISH,
    ...{ to: "a", whole: true, isAgain: true },
  });
  expect(wishes.seen(false)).toBe(false);
});

test("another drawing owes nothing of what was done out of sight in the last one", () => {
  const wishes = new Wishes(visible);
  wishes.ask({ to: "a" });
  done(wishes, 1);
  wishes.begin();
  expect(wishes.seen(false)).toBe(false);
  expect(wishes.take()).toEqual(NO_WISH);
});

test.each([
  ["nothing", [], NO_WISH],
  [
    "the last node that is there, with all steps",
    [{ zoom: 1 }, { to: "a" }, { zoom: 1 }, { to: "b" }, { to: "x" }],
    { ...NO_WISH, to: "b", zoom: 2 },
  ],
  [
    "some nodes, with the steps since",
    [{ zoom: 1 }, { to: ["a", "x"] }, { zoom: 2 }, { to: ["x"] }, { zoom: 1 }],
    { ...NO_WISH, to: ["a", "x"], zoom: 3 },
  ],
  [
    "the whole graph, and nothing from before",
    [{ to: "a" }, { zoom: 1 }, { whole: true }],
    { ...NO_WISH, whole: true },
  ],
  [
    "another layout, also where the whole is asked for since",
    [{ to: "a" }, { anew: true }, { zoom: 1 }, { whole: true }],
    { ...NO_WISH, anew: true, whole: true },
  ],
] satisfies [string, Partial<Wish>[], object][])(
  "asked for one after the other, what comes of it is %s",
  (_, asks, outcome) => {
    const wishes = new Wishes(visible);
    asks.forEach((ask) => wishes.ask(ask));
    expect(wishes.take()).toEqual(outcome);
  },
);

test("out of sight, calls for nodes that never come take nothing back, however many, and only the last of them are kept", () => {
  let graph = visible();
  const wishes = new Wishes(() => graph);
  wishes.ask({ to: "a" });
  for (let i = 0; i < 100; i += 1) {
    wishes.ask({ to: `x${i}` });
    wishes.ask({ zoom: 1 });
    if (i % 2) done(wishes, 1);
  }
  const lookAgain = () => {
    wishes.seen(true);
    return done(wishes, 1).now;
  };
  expect(lookAgain()).toMatchObject({ to: "a", zoom: 100 });
  graph = graphOf("a", "b", "x0");
  expect(lookAgain()).toMatchObject({ to: "a", zoom: 100 });
  graph = graphOf("a", "b", "x0", "x99");
  expect(lookAgain()).toMatchObject({ to: "x99", zoom: 100 });
});

test("sent to a node that is gone when the graph is seen, the view is kept", () => {
  let graph = visible();
  const wishes = new Wishes(() => graph);
  wishes.ask({ to: "b" });
  done(wishes, 1);
  done(wishes, 1, true);
  wishes.ask({ to: "b" });
  done(wishes, 1);
  graph = graphOf("a");
  wishes.seen(true);
  expect(wishes.take()).toEqual(NO_WISH);
});
