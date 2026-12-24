// What the names keep from one drawing to the next, and from one to the other: the sides of those that are singled out,
// and what each name that is cut says.
import { expect, test } from "vitest";
import type { Candidate, Named } from "./candidates.ts";
import { Said } from "./said.ts";
import type { Text } from "./spots.ts";
import { Stands, type Stand } from "./stands.ts";

const RIGHT: Stand = { side: "right", lines: ["a"] };
const LEFT: Stand = { side: "left", lines: ["a"] };

test("the place of a node that is singled out is looked for once, until other names, another way or another node", () => {
  const stands = new Stands();
  const [names, others] = [new Map(), new Map()];
  const found = (stand: Stand) => stands.of("a", () => stand).side;
  stands.begin([names, "plain"], new Set(["a"]));
  expect(found(RIGHT)).toBe("right");
  stands.begin([names, "plain"], new Set(["a", "b"]));
  expect(found(LEFT)).toBe("right");
  stands.begin([others, "plain"], new Set(["a"]));
  expect(found(LEFT)).toBe("left");
  stands.begin([others, "pills"], new Set(["a"]));
  expect(found(RIGHT)).toBe("right");
  // Not singled out in between
  stands.begin([others, "pills"], new Set());
  stands.begin([others, "pills"], new Set(["a"]));
  expect(found(LEFT)).toBe("left");
});

const text: Text = {
  width: (of) => 10 * of.length,
  height: 16,
  most: 200,
  cut: (of, most) => `${of.slice(0, most / 10 - 1)}…`,
};

const named = (label: string): Named => ({
  ...{ label, size: 10, heads: 0 },
  ...{ marked: false, leads: false },
});

const cut = (...lines: string[]): Candidate => ({
  spot: {
    ...{ side: "right", lines, w: 100, h: 16 },
    ...{ x0: 60, y0: 0, x1: 0, y1: 0 },
  },
  look: { heads: true, beyond: 0, most: 0 },
  ...{ promised: false, free: 0, taken: 0, cut: 0 },
});

const FIRST = named("Kidney cancer");
const SECOND = named("Kidney cancers of the young");

test("a name that is cut may not say what another one says in full", () => {
  const said = new Said([FIRST, SECOND], text);
  expect(said.has(SECOND, cut("Kidney cancer…"))).toBe(true);
  // All but a letter of another is read as that too: the sign of the cut stands where one would
  expect(said.has(SECOND, cut("Kidney cance…"))).toBe(true);
  expect(said.has(SECOND, cut("Kidney cancers of…"))).toBe(false);
  expect(said.has(FIRST, cut("Kidney cancer"))).toBe(false);
});

test("what is said by a name is taken until that name stands there no more, and by no other", () => {
  const said = new Said([], text);
  const one = cut("Kidney…");
  expect(said.say(FIRST, one)).toBe(true);
  expect(said.say(SECOND, one)).toBe(false);
  expect(said.has(SECOND, one)).toBe(true);
  expect(said.has(FIRST, one)).toBe(false);
  // Another one that does not stand there takes nothing back
  said.unsay(SECOND, one);
  expect(said.has(SECOND, one)).toBe(true);
  said.unsay(FIRST, one);
  expect(said.has(SECOND, one)).toBe(false);
  expect(said.say(SECOND, one)).toBe(true);
});

test("a name in full says nothing that another one may not", () => {
  const said = new Said([], text);
  expect(said.say(FIRST, cut("Kidney cancer"))).toBe(false);
  said.unsay(FIRST, cut("Kidney cancer"));
  expect(said.has(SECOND, cut("Kidney…"))).toBe(false);
});

test("a place where a name would say what another does is taken by the name in full, and the others stay", () => {
  const said = new Said([FIRST, SECOND], text);
  const fine = cut("Kidney cancers of…");
  const same = cut("Kidney cancer…");
  const it = { name: SECOND, candidates: [same, fine] };
  const apart = said.toldApart(it).candidates;
  expect(apart.at(-1)).toBe(fine);
  expect(apart.length).toBeGreaterThan(1);
  for (const one of apart.slice(0, -1)) {
    expect(one.spot.lines.join(" ").replace(/\s+/g, " ")).toBe(SECOND.label);
    expect(one.cutTo).toEqual(same.spot.lines);
  }
  const free = { name: SECOND, candidates: [fine] };
  expect(said.toldApart(free)).toEqual(free);
});

test("what two names say alike by leaving off a letter may be said by neither", () => {
  const [one, other] = [named("Lobe 12"), named("Lobe 13")];
  const said = new Said([one, other], text);
  expect(said.has(one, cut("Lobe 1…"))).toBe(true);
  expect(said.has(other, cut("Lobe 1…"))).toBe(true);
});

test("a name that two nodes have may still be cut: it is read as itself", () => {
  const said = new Said([FIRST, named(FIRST.label)], text);
  expect(said.has(FIRST, cut("Kidney cance…"))).toBe(false);
});
