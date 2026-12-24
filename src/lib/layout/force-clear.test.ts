// Small force graphs as they are shown whole: their nodes move as far as it takes to clear the picture.
import { expect, test } from "vitest";
import { scattered, VIEWS } from "../../../test/made-up.ts";
import {
  apartDots,
  onDots,
  onEachOther,
  runThrough,
} from "../../../test/picture-checks.ts";
import { wholeView } from "../../../test/whole-view.ts";

// Where there is least room
test("in a narrow view no dot or name of 60 graphs is covered, and lines seldom run through a dot", () => {
  const covered: string[] = [];
  let through = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const picture = wholeView(scattered(seed), {
      view: VIEWS.narrow,
      layout: "force",
    });
    const [dots, names] = [picture.dots(), picture.names()];
    for (const fault of [
      ...apartDots(dots),
      ...onEachOther(names),
      ...onDots(names, dots),
    ])
      covered.push(`seed ${seed}: ${fault}`);
    through += runThrough(picture.lines(), dots).length;
  }
  expect(covered).toEqual([]);
  // Not a promise for each graph: fewer than one for every four of them
  expect(through).toBeLessThan(15);
}, 60_000);
