// Names that are placed in other steps, or once more: on made-up graphs with labels of many words, or alike but for their
// end, which are cut at first and stand in full closer up.
import { expect, test } from "vitest";
import {
  labelled,
  SHAPES,
  VIEWS,
  type LABELS,
  type ShapeName,
  type ViewName,
} from "../../test/made-up.ts";
import { onEachOther } from "../../test/picture-checks.ts";
import { wholeView, type Written } from "../../test/whole-view.ts";
import type { Cover } from "./names/choice.ts";
import type { GraphLayout } from "./types.ts";

type Case = readonly [
  shape: ShapeName,
  size: number,
  labels: keyof typeof LABELS,
  layout: GraphLayout,
  view: ViewName,
];

const dataOf = ([shape, size, labels]: Case) =>
  labelled(SHAPES[shape](size), labels);
const viewOf = (of: Case, covers: readonly Cover[] = []) =>
  wholeView(dataOf(of), { view: VIEWS[of[4]], layout: of[3], covers });

const ZOOMS = [1, 1.07, 1.5, 2.25, 3.4, 4.62, 7.6, 10];
const CLOSEST = 10;

const said = (names: readonly Written[]) =>
  names.map(({ id, side, lines }) => `${id} ${side} ${lines.join("|")}`);
const seen = ({ names }: ReturnType<typeof wholeView>) =>
  ZOOMS.map((zoom) => [zoom, said(names(zoom))] as const);

const WORDY: Case[] = [
  ["centred", 99, "words", "hierarchy", "narrow"],
  ["wide", 99, "words", "hierarchy", "wide"],
  ["wide", 99, "words", "radial", "wide"],
  ["centred", 99, "words", "grid", "narrow"],
];

test.each(WORDY)(
  "%s of %i nodes, labels %s, %s, %s: a view that jumps closer and comes back has the names of one that goes in steps",
  (...of) => {
    const steps = seen(viewOf(of));
    const jump = viewOf(of);
    jump.names();
    jump.names(CLOSEST);
    expect(seen(jump)).toEqual(steps);
  },
);

test.each([
  ["twoParents", 45, "alikeLong", "force", "wide"],
  ["dense", 99, "alike", "hierarchy", "wide"],
  ["dense", 99, "alikeLong", "hierarchy", "wide"],
] satisfies Case[])(
  "%s of %i nodes, labels %s, %s, %s: no name lies on another at any zoom",
  (...of) => {
    const { names } = viewOf(of);
    for (const zoom of ZOOMS)
      expect([zoom, onEachOther(names(zoom))]).toEqual([zoom, []]);
  },
);

const ALIKE: Case[] = [
  ["deep", 99, "alike", "hierarchy", "wide"],
  ["deep", 99, "alike", "grid", "wide"],
  ["dense", 45, "alikeLong", "radial", "wide"],
  ["wide", 45, "alike", "force", "wide"],
];

test.each([...WORDY, ...ALIKE])(
  "%s of %i nodes, labels %s, %s, %s: chosen again for the same graph the names are the same at every zoom",
  (...of) => {
    const it = viewOf(of);
    const before = seen(it);
    it.choose();
    it.names(CLOSEST);
    expect(seen(it)).toEqual(before);
  },
);

test.each(ALIKE)(
  "%s of %i nodes, labels %s, %s, %s: no name of the whole view is lost when something else has changed",
  (...of) => {
    const covers: Cover[] = [];
    const { names, choose } = viewOf(of, covers);
    const before = said(names());
    // At the very edge, where no name is
    covers.push({ x: 0, y: 0, width: 1, height: 1 });
    choose();
    const after = new Set(said(names()));
    expect(before.filter((name) => !after.has(name))).toEqual([]);
  },
);
