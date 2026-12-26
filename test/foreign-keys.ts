// A watch on every `Map` and `Set`, and values that nothing else uses (test/primitives.ts), to tell the application's
// ids, types and labels apart from all other keys: the package's own counters and keys of drawn nodes are small numbers
// and their texts, up to some thousands. Booleans, null and undefined are too few to be chosen, a symbol and a function
// are no id, type or label, and an object is known as itself.
import { isForeignBigint, KINDS } from "./primitives.ts";

/** Numbers and texts of digits from here on are no index, count, time or size that anything makes of its own */
const FIRST = 7_000_000_000;
const RANGE = 1_000_000_000;
const TOO_LONG = 16_384;

// The types of the package say texts; unchecked data says otherwise
export const number = (i: number) => KINDS.number(i) as unknown as string;
export const bigint = (i: number) => KINDS.bigint(i) as unknown as string;
export const digits = KINDS.digits;
export const text = KINDS.text;

const isForeign = (value: number) => value >= FIRST && value < FIRST + RANGE;
const DIGITS = /^\d{1,20}$/;

function fault(key: unknown): string | undefined {
  if (typeof key === "number" && isForeign(key)) return `the number ${key}`;
  if (typeof key === "bigint" && isForeignBigint(key))
    return `the BigInt ${key}`;
  if (typeof key !== "string") return undefined;
  if (DIGITS.test(key) && isForeign(Number(key)))
    return `the text of digits "${key}"`;
  if (key.length >= TOO_LONG) return `a text of ${key.length} letters`;
  return undefined;
}

// Whose own keys are theirs to choose. Not svelte's `each.js`: the keys of its blocks are the ones our components give
const NOT_OURS =
  /node_modules\/(svelte\/(?!src\/internal\/client\/dom\/blocks\/each\.js)|graphology|sigma|jsdom|@testing-library|@vitest|vitest)/;
const TESTS = /\/test\/|\.test\.ts/;
const FILE = /(\/[^\s():]+):(\d+):\d+/;

// The file and line that asked a `Map` or `Set`, or undefined where that is none of ours
function place(stack: string): string | undefined {
  const caller = stack
    .split("\n")
    .slice(1)
    .filter((frame) => !frame.includes("/test/foreign-keys.ts"))
    .map((frame) => FILE.exec(frame))
    .find(Boolean);
  if (!caller) return undefined;
  const [, file, line] = caller;
  if (NOT_OURS.test(file) || TESTS.test(file)) return undefined;
  return `${file.replace(/^.*?\/(src|node_modules)\//, "$1/")}:${line}`;
}

/** Puts a watch on until `end`. `found` names each place of ours that used a foreign key, with one of each kind */
export function watchKeys() {
  // No `Map`, which would watch itself
  const found: Record<string, string> = {};
  // The maps of an application's own, which have its keys
  const own = new WeakSet<object>();
  const depth = Error.stackTraceLimit;
  Error.stackTraceLimit = 40;
  const ends: (() => void)[] = [() => (Error.stackTraceLimit = depth)];
  let seen = 0;

  const note = (of: object, key: unknown) => {
    seen += 1;
    const what = fault(key);
    if (what === undefined || own.has(of)) return;
    const at = place(new Error().stack ?? "");
    // Each kind at each place
    if (at) found[`${at} has ${what.slice(0, 10)}`] ??= `${at} has ${what}`;
  };
  const watch = (prototype: object, method: string) => {
    const methods = prototype as Record<string, (...all: unknown[]) => unknown>;
    const real = methods[method];
    methods[method] = function (this: object, ...all: unknown[]) {
      note(this, all[0]);
      return real.apply(this, all);
    };
    ends.push(() => (methods[method] = real));
  };
  // A `Map` or `Set` that is made of a list puts it in by `set` or `add`, which are these then
  for (const method of ["get", "set", "has", "delete"])
    watch(Map.prototype, method);
  for (const method of ["add", "has", "delete"]) watch(Set.prototype, method);

  return {
    /** Has the keys of this map, the application's own, pass */
    exempt: <Of extends object>(map: Of): Of => (own.add(map), map),
    /** How often any `Map` or `Set` was asked, to see that the watch is on */
    seen: () => seen,
    found: () => Object.values(found).sort(),
    end: () => ends.splice(0).forEach((end) => end()),
  };
}
