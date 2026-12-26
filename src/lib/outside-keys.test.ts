// @vitest-environment node
// Engines find some values in a Map, a Set or a table of texts by a rule that anybody can reckon with, so that whoever
// sends the data can choose thousands of them that all collide. So no value of the application's is a key as it is:
// `keyOf` makes a key of it, `givenOf` gives back exactly what was given, and `knownAs` is the key, or the value itself
// where there is none. Every part of the package knows the application's ids, types and labels by these.
import { expect, test } from "vitest";
import { KINDS, ODD } from "../../test/primitives.ts";
import * as data from "./data.ts";

interface Made {
  readonly keyOf: (value: unknown) => unknown;
  readonly givenOf: (key: unknown) => unknown;
  readonly knownAs: (value: unknown) => unknown;
}

/** The three, which each test first sees to be there */
function made(): Made {
  const { keyOf, givenOf, knownAs } = data as unknown as Partial<Made>;
  expect(
    [typeof keyOf, typeof givenOf, typeof knownAs],
    "src/lib/data.ts is to export keyOf, givenOf and knownAs",
  ).toEqual(["function", "function", "function"]);
  return { keyOf, givenOf, knownAs } as Made;
}

/** Numbers of a fixed seed (mulberry32), so that a failure comes again */
function seeded(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) % below;
  };
}

// What keys may be made of, so that texts that look like one come often
const LETTERS = [
  ...["\u0000", "\u0001", "0", "1", "2", "9", "a", "b", "n", "s", "i"],
  ...[":", " ", "-", ".", "e", "+", "#", "\ud800", "\udc00"],
];
function drawn(count: number): unknown[] {
  const below = seeded(20);
  const word = () =>
    Array.from({ length: below(7) }, () => LETTERS[below(LETTERS.length)]).join(
      "",
    );
  const kinds: (() => unknown)[] = [
    word,
    () => below(100) - 50,
    () => below(100) / 8,
    () => BigInt(below(100) - 50),
    () => (BigInt(below(100)) << 64n) + BigInt(below(3)),
    () => below(2) === 0,
    ...Object.values(KINDS)
      .filter((of) => of !== KINDS.text)
      .map((of) => () => of(below(100))),
  ];
  return Array.from({ length: count }, () => kinds[below(kinds.length)]());
}

/** All of them, and the keys that are made of them, and those of the keys */
function universe(keyOf: Made["keyOf"]): unknown[] {
  const given = [...ODD, ...drawn(5_000)];
  const once = given.map(keyOf).filter((key) => key !== undefined);
  const twice = once.map(keyOf).filter((key) => key !== undefined);
  // One of each value: a Set takes for one what is one in a Map, as 0 and -0, and NaN and NaN
  return [...new Set([...given, ...once, ...twice])];
}

const KEYED = new Set(["string", "number", "bigint", "boolean"]);
const hasKey = (value: unknown) =>
  KEYED.has(typeof value) || typeof value === "object";
const shortly = (value: unknown) =>
  typeof value === "string" ? JSON.stringify(value) : String(value);

test("a text, number, BigInt or boolean has a text for its key, an object is known as itself, and nothing else has one", () => {
  const { keyOf, knownAs } = made();
  const wrong = universe(keyOf).filter((value) => {
    const key = keyOf(value);
    if (KEYED.has(typeof value)) return typeof key !== "string";
    return key !== (typeof value === "object" ? value : undefined);
  });
  expect(wrong.map(shortly)).toEqual([]);
  for (const value of ODD) expect(knownAs(value)).toBe(keyOf(value) ?? value);
});

test("two values have one key only where they are of one kind and the same, also where one looks like the other's key", () => {
  const { keyOf } = made();
  const byKey = new Map<unknown, unknown>();
  const shared: string[] = [];
  for (const value of universe(keyOf).filter(hasKey)) {
    const key = keyOf(value);
    if (byKey.has(key))
      shared.push(`${shortly(byKey.get(key))} and ${shortly(value)}`);
    byKey.set(key, value);
  }
  expect(shared).toEqual([]);
});

test("a key gives back exactly what was given, and -0 is one with 0, which comes back", () => {
  const { keyOf, givenOf } = made();
  const lost = universe(keyOf)
    .filter(hasKey)
    .filter(
      (value) =>
        !Object.is(givenOf(keyOf(value)), Object.is(value, -0) ? 0 : value),
    );
  expect(lost.map(shortly)).toEqual([]);
  expect(keyOf(-0)).toBe(keyOf(0));
  expect(Object.is(givenOf(keyOf(-0)), 0)).toBe(true);
});

test("no key is a text of digits only of up to 20 digits, and an ordinary text stays as it is", () => {
  const { keyOf } = made();
  const digits = universe(keyOf)
    .map(keyOf)
    .filter((key) => typeof key === "string" && /^\d{1,20}$/.test(key));
  expect(digits).toEqual([]);
  const ordinary = ["heart", "part_of", "Left lung", "urn:x:1", "a1", "1a"];
  expect(ordinary.map(keyOf)).toEqual(ordinary);
});

const LENGTHS = Array.from({ length: 11 }, (_, i) => 16_380 + i);

test("a plain text of up to 16,383 letters comes back from its key, and one of more has none", () => {
  const { keyOf, givenOf } = made();
  for (const length of LENGTHS) {
    const text = "t".repeat(length);
    if (length < 16_384) expect(givenOf(keyOf(text))).toBe(text);
    else expect([length, keyOf(text)]).toEqual([length, undefined]);
  }
});

test("a text near the longest that begins as a key may, and a BigInt of as many digits, come back or are refused", () => {
  const { keyOf, givenOf } = made();
  // With the beginning of each kind of key
  const starts = ["\u0000", "\u0001", "-", "0"].concat(
    ["1", 1, 1n, true, ""].map((value) => String(keyOf(value)).slice(0, 2)),
  );
  const long: unknown[] = [
    ...starts.flatMap((start) =>
      LENGTHS.map((length) => start.padEnd(length, "t")),
    ),
    ...LENGTHS.map((length) => "1".repeat(length)),
    ...[16_380, 16_384, 16_400].map((places) => 10n ** BigInt(places)),
  ];
  const wrong = long.filter((value) => {
    const key = keyOf(value);
    if (key === undefined) return false;
    return (
      typeof key !== "string" || key.length >= 16_384 || givenOf(key) !== value
    );
  });
  expect(wrong.map((value) => String(value).length)).toEqual([]);
});
