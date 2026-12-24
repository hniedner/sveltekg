// What holds of the names of any crowd, at every zoom: made-up crowds of a few dozen nodes with lines among them.
import { beforeAll, expect, test } from "vitest";
import {
  crowdOf,
  onEachOther,
  placedIn,
  withoutNeed,
  ZOOMS,
  type Crowded,
} from "../../../test/name-crowds.ts";
import type { Standing } from "./named.ts";
import { isCut, saidBy } from "./spots.js";

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

const placedAll = () =>
  SEEDS.map((seed) => {
    const crowd = crowdOf(seed);
    const at = placedIn(crowd);
    return {
      ...{ seed, crowd },
      zooms: ZOOMS.map((closer) => [closer, at(closer)] as const),
    };
  });
// Placed once, for all the claims: many crowds take longer than one test is given
let kept: ReturnType<typeof placedAll> = [];
beforeAll(() => {
  kept = placedAll();
}, 60_000);
// Each crowd and zoom at which something is wrong
function wrong(
  what: (
    crowd: Crowded,
    shown: ReadonlyMap<number, Standing>,
    closer: number,
  ) => readonly unknown[],
): string[] {
  return kept.flatMap(({ seed, crowd, zooms }) =>
    zooms
      .filter(([closer, shown]) => what(crowd, shown, closer).length > 0)
      .map(([closer]) => `crowd ${seed} at ${closer}`),
  );
}

test("no name lies on another", () => {
  expect(wrong(onEachOther)).toEqual([]);
});

test("a name that shows stays as the view comes closer", () => {
  const gone = kept.flatMap(({ seed, zooms }) =>
    zooms
      .slice(1)
      .flatMap(([closer, shown], i) =>
        [...zooms[i][1].keys()]
          .filter((name) => !shown.has(name))
          .map((name) => `crowd ${seed}: ${name} at ${closer}`),
      ),
  );
  expect(gone).toEqual([]);
});

test("a name that shows keeps its side and loses nothing of what it says as the view comes closer", () => {
  const changed = kept.flatMap(({ seed, zooms }) =>
    zooms.slice(1).flatMap(([closer, shown], i) =>
      [...zooms[i][1]]
        .filter(([name, before]) => {
          const now = shown.get(name)!;
          const said = saidBy(now.lines);
          return (
            now.side !== before.side || !said.startsWith(saidBy(before.lines))
          );
        })
        .map(([name]) => `crowd ${seed}: ${name} at ${closer}`),
    ),
  );
  expect(changed).toEqual([]);
});

test("no name that is cut reads as another name does", () => {
  const twice = wrong(({ names }, shown) => {
    const all = [...shown].map(([i, { lines }]) => ({
      label: names[i].label,
      said: saidBy(lines),
      isCut: isCut(names[i].label, lines),
    }));
    return all.filter(
      (one) =>
        one.isCut &&
        all.some((b) => b.label !== one.label && b.said === one.said),
    );
  });
  expect(twice).toEqual([]);
});

test("a name that has free room at its node, away from all else, is there", () => {
  expect(wrong(withoutNeed)).toEqual([]);
});

test("close up every name is on three lines at most, and only from far closer on more", () => {
  const many = wrong((_, shown, closer) =>
    closer < 16 ? [...shown].filter(([, { lines }]) => lines.length > 3) : [],
  );
  expect(many).toEqual([]);
});
