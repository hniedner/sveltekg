// How ranks share the room along a hierarchy: ways between them, none before the first, and spare room up to a limit in
// the ranks and the rest in the ways.
import { expect, test } from "vitest";
import { ranksAlong } from "./ranks/tries.ts";
import type { Form } from "./ranks/form.ts";

// Only the depth of a rank counts here: before and after its place
const [BEFORE, AFTER] = [10, 20];
const form = { depth: () => [BEFORE, AFTER] } as unknown as Form;
const DEEP = BEFORE + AFTER;
// The way before each rank; before the first there is none
const NEEDED = [12, 30, 50];
const PLAIN = 3 * DEEP + 30 + 50;

test.each([0, 40, 100, 1000])(
  "with %i units to spare the ranks take exactly so much more, none more than twice as deep",
  (spare) => {
    const { end, ways, times, along } = ranksAlong(form, NEEDED, spare, 2);
    expect(end).toBeCloseTo(PLAIN + spare);
    // The first to grow takes all it may
    expect(Math.max(...times)).toBeCloseTo(spare > 0 ? 2 : 1);
    // The first rank begins at the start
    expect(along[0]).toBeCloseTo(times[0] * BEFORE);
    // No way is narrower than needed
    ways.forEach(([from, to], i) => {
      expect(to - from).toBeGreaterThanOrEqual(NEEDED[i + 1] - 1e-9);
    });
  },
);
