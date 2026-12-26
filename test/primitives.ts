// Every kind of value that stands in an application's data, in one list: what a key is made of
// (src/lib/outside-keys.test.ts), and what of it a sender can choose (test/foreign-keys.ts).

const TWO_64 = 1n << 64n;

/** The i-th of a kind, from a range that nothing else uses, or one that holds i whole */
export const KINDS = {
  number: (i: number) => 7_000_000_000 + i,
  fraction: (i: number) => 7_000_000_000.5 + i,
  /** All of them are equal in their low 64 bits */
  bigint: (i: number) => (BigInt(7_000_000_000 + i) << 64n) + 1n,
  /** A text of digits only, as "131072", of which Chromium takes its hash from the number */
  digits: (i: number) => `${7_000_000_000 + i}`,
  /** A text of exactly the longest that an id or a type can be, told apart by its end */
  text: (i: number) => `${i}`.padStart(16_383, "f"),
} as const;

export const isForeignBigint = (value: bigint): boolean => value >= TWO_64;

/** Values of each kind of which there are few, so that nobody can choose thousands of them, and the hostile ones */
export const ODD: readonly unknown[] = [
  // Numbers, of which -0 is 0 in a Map
  ...[0, -0, 1, -1, 1.5, -2.25, 1e21, 1e-7, NaN, Infinity, -Infinity],
  ...[Number.MAX_SAFE_INTEGER, Number.MIN_VALUE, Number.MAX_VALUE],
  // BigInts
  ...[0n, 1n, -1n, TWO_64, TWO_64 + 1n, -TWO_64 - 1n],
  // The other kinds
  ...[true, false, null, undefined, Symbol("a"), () => "a", {}, ["1"]],
  // Texts that read as one of the above
  ...["", "0", "-0", "1", "-1", "1.5", "1e+21", "1n", "true", "false"],
  ...["NaN", "Infinity", "null", "undefined", "[object Object]"],
  // Texts that a lookup or an encoding may take for something else
  ...["__proto__", "constructor", "toString", "hasOwnProperty"],
  ...["\ud800", "\udc00", "\ud800a", "a\udc00", "\ud800\udc00", "\ufffd"],
  ...["\u0000", "\u00001", "\u0000n1", "\u00000", "\u0001", "\u0000\u0000"],
  ...["number:1", "n:1", "s:1", "#1", "n1", "s1", " 1", "1 ", "01", "1.0"],
  // Of 1 to 30 places
  ...Array.from({ length: 30 }, (_, i) =>
    "123456789012345678901234567890".slice(0, i + 1),
  ),
  ...[1, 2, 19, 20, 21, 30].map((places) => "0".repeat(places)),
];
