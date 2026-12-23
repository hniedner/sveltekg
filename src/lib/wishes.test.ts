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

// Takes what is asked for and says that it was done in this picture
function done(wishes: Wishes, picture: number | undefined) {
  const now = wishes.take();
  wishes.did(now, picture);
  return now;
}

test("what is asked for is taken once", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a" });
  wishes.ask({ zoom: 1 });
  expect(done(wishes, 1)).toEqual({ ...NO_WISH, to: "a", zoom: 1 });
  expect(done(wishes, 1)).toEqual(NO_WISH);
});

test("what was done in a picture is done once more in the one that replaces it, before what is asked for since", () => {
  const wishes = new Wishes();
  wishes.ask({ anew: true, to: "a", zoom: 1 });
  done(wishes, 1);
  wishes.ask({ to: "b" });
  done(wishes, 1);
  wishes.ask({ zoom: 1 });
  wishes.again();
  expect(done(wishes, 2)).toEqual({ ...NO_WISH, to: "b", zoom: 2 });
  expect(done(wishes, 2)).toEqual(NO_WISH);
});

test("what was done in a picture before that is not", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "a", zoom: 1 });
  done(wishes, 1);
  done(wishes, 2);
  wishes.again();
  expect(wishes.take()).toEqual(NO_WISH);
});

test("while there is no picture yet all is kept, whatever changes meanwhile", () => {
  const wishes = new Wishes();
  wishes.ask({ to: "old" });
  done(wishes, 1);
  done(wishes, undefined);
  wishes.ask({ to: "a" });
  done(wishes, undefined);
  done(wishes, undefined);
  wishes.again();
  expect(done(wishes, 4)).toEqual({ ...NO_WISH, to: "a" });
});

test("for another drawing a flight is kept and zooms are not, nor what was done in the last one", () => {
  const wishes = new Wishes();
  wishes.ask({ zoom: 3 });
  done(wishes, 1);
  wishes.ask({ to: "a", zoom: 1 });
  wishes.begin();
  expect(done(wishes, 1)).toEqual({ ...NO_WISH, to: "a" });
  wishes.again();
  expect(wishes.zoom).toBe(0);
});
