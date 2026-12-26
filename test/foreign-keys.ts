// A watch on every `Map` and `Set`, and a graph of values that nothing else uses, to tell the application's ids and types
// apart from all other keys.

/** Numbers from here on are no index of an array, and no count, time or size that anything makes of its own */
const FIRST = 7_000_000_000;
const RANGE = 1_000_000_000;
const TOO_LONG = 16_384;

export const number = (i: number) => (FIRST + i) as unknown as string;
/** A text of exactly the longest that an id or a type can be, told apart by its end */
export const text = (i: number) => `${i}`.padStart(TOO_LONG - 1, "f");

function fault(key: unknown): string | undefined {
  if (typeof key === "number" && key >= FIRST && key < FIRST + RANGE)
    return `the number ${key}`;
  if (typeof key === "string" && key.length >= TOO_LONG)
    return `a text of ${key.length} letters`;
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

/** Puts a watch on until `end`. `found` names each place of ours that used a foreign key, with what it used there */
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
    if (at) found[at] ??= what;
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
    found: () =>
      Object.keys(found)
        .sort()
        .map((at) => `${at} has ${found[at]}`),
    end: () => ends.splice(0).forEach((end) => end()),
  };
}
