// What pills and labels off promise on whole made-up graphs, with the names written by the drawing's own writer over
// the places, the view and the lines that a drawing has (test/whole-view.ts).
import { expect, test } from "vitest";
import { withFonts, type Ink } from "../../test/label-stage.ts";
import {
  SHAPES,
  VIEWS,
  scattered,
  type ShapeName,
  type ViewName,
} from "../../test/made-up.ts";
import { onDots, onEachOther } from "../../test/picture-checks.ts";
import { wholeView, type Dot, type Written } from "../../test/whole-view.ts";
import type { GraphData } from "./data.ts";

withFonts();

// Between a pill and the circle of its own dot, at most, in pixels; more only by the length of the arrow heads that
// end at that dot, past which it may stand
const ADJOINS = 6;
// Of an arrow head in widths of its line, as the drawing library has it
const HEAD = 5;

type Whole = ReturnType<typeof wholeView>;
type Point = { readonly x: number; readonly y: number };

const bare = (text: string) => text.replace(/\s|…/g, "");
const isIn = ({ x, y }: Point, box: Ink) =>
  x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height;

const away = (point: Point, box: Written) =>
  Math.hypot(
    point.x - Math.max(box.x, Math.min(point.x, box.x + box.width)),
    point.y - Math.max(box.y, Math.min(point.y, box.y + box.height)),
  );

// The rounded grounds of a drawing, each with the node whose name stands on it: by what is written there, and of two
// whose names are cut alike the nearer one
function pillsOf(data: GraphData, whole: Whole): Written[] {
  const drawn = whole.drawnLabels();
  const dots = whole.dots();
  const fills = drawn.filter(({ does }) => does === "fill");
  return drawn
    .filter(({ does, isRounded }) => does === "plate" && isRounded)
    .map((plate) => {
      const lines = fills
        .filter((it) => isIn({ x: it.x + it.width / 2, y: it.y }, plate))
        .map(({ text }) => text);
      const says = bare(lines.join(""));
      const box = { ...plate, label: says, lines, side: "" };
      const of = data.nodes.filter(({ label }) => bare(label).startsWith(says));
      const [nearest] = dots
        .filter(({ id }) => of.some((node) => node.id === id))
        .sort(
          (a, b) => away(a, { ...box, id: "" }) - away(b, { ...box, id: "" }),
        );
      return { ...box, id: nearest.id };
    });
}

const offItsDot = (pills: readonly Written[], whole: Whole) =>
  pills.flatMap((pill) => {
    const dot = whole.dots().find(({ id }) => id === pill.id)!;
    const gap = away(dot, pill) - dot.r;
    const heads = whole
      .lines()
      .filter(({ target }) => target === pill.id)
      .map(({ width }) => HEAD * width);
    return gap > ADJOINS + Math.max(0, ...heads)
      ? [`${pill.id} ${gap.toFixed(1)} px off`]
      : [];
  });

// Whether the piece from a to b reaches into the box, a pixel inside of its sides
function meets(a: Point, b: Point, box: Written): boolean {
  let [from, to] = [0, 1];
  for (const [at, step, low, high] of [
    [a.x, b.x - a.x, box.x + 1, box.x + box.width - 1],
    [a.y, b.y - a.y, box.y + 1, box.y + box.height - 1],
  ]) {
    if (step === 0 && (at <= low || at >= high)) return false;
    if (step === 0) continue;
    const [one, other] = [(low - at) / step, (high - at) / step];
    from = Math.max(from, Math.min(one, other));
    to = Math.min(to, Math.max(one, other));
  }
  return from < to;
}

// The pills over more lines of other nodes than eight
const overMany = (pills: readonly Written[], whole: Whole) =>
  pills.flatMap((pill) => {
    const under = whole
      .lines()
      .filter(({ source, target }) => ![source, target].includes(pill.id))
      .filter(({ through }) =>
        through.slice(1).some((to, i) => meets(through[i], to, pill)),
      );
    return under.length > 8 ? [`${pill.id} over ${under.length} lines`] : [];
  });

// The middle of each arrow head, which is at the end of its line, at the dot of its target
function headsOf(whole: Whole): Dot[] {
  const dots = new Map(whole.dots().map((dot) => [dot.id, dot]));
  return whole.lines().flatMap(({ source, target, width, through }) => {
    if (source === target) return [];
    const [from, to] = through.slice(-2);
    const long = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const half = (HEAD * width) / 2;
    const off = dots.get(target)!.r + half;
    return [
      {
        id: `${source}>${target}`,
        r: 0.7 * half,
        x: to.x - (off * (to.x - from.x)) / long,
        y: to.y - (off * (to.y - from.y)) / long,
      },
    ];
  });
}

const CASES: [string, GraphData, ViewName][] = [
  ...(
    [
      ["centred", 48, "wide"],
      ["wide", 99, "wide"],
      ["wide", 48, "middle"],
      ["twoParents", 99, "wide"],
      ["deep", 48, "narrow"],
      ["dense", 30, "middle"],
      ["dense", 99, "wide"],
    ] as [ShapeName, number, ViewName][]
  ).map(([shape, size, view]): [string, GraphData, ViewName] => [
    `${shape} of ${size} in the ${view} view`,
    SHAPES[shape](size),
    view,
  ]),
  ...[1, 2, 3, 4].map((seed): [string, GraphData, ViewName] => [
    `scattered, seed ${seed}`,
    scattered(seed),
    "middle",
  ]),
];

test.each(CASES)(
  "with pills, %s: as many names as plain, each beside its dot, on no name, dot or arrow head, over eight lines at most",
  (_, data, view) => {
    const plain = wholeView(data, { view: VIEWS[view] }).names().length;
    const whole = wholeView(data, { view: VIEWS[view], way: "pills" });
    const pills = pillsOf(data, whole);
    expect(plain).toBeGreaterThan(2);
    expect(pills.length).toBeGreaterThanOrEqual(plain);
    expect(onEachOther(pills)).toEqual([]);
    expect(onDots(pills, whole.dots())).toEqual([]);
    expect(onDots(pills, headsOf(whole))).toEqual([]);
    expect(offItsDot(pills, whole)).toEqual([]);
    expect(overMany(pills, whole)).toEqual([]);
  },
);

test.each(CASES.slice(0, 3))(
  "with labels off, %s: only the hovered, selected and spotlit nodes are named",
  (_, data, view) => {
    const states = {
      n1: { isHovered: true },
      n5: { selected: true },
      n9: { spotlit: true },
      n12: { muted: true },
    };
    const whole = wholeView(data, { view: VIEWS[view], way: "off", states });
    const texts = whole
      .drawnLabels()
      .filter(({ does }) => does === "fill")
      .map(({ text }) => text);
    const names = ["n1", "n5", "n9"].map(
      (id) => data.nodes.find((node) => node.id === id)!.label,
    );
    expect(bare(texts.join(" ")).length).toBeGreaterThan(0);
    // A name may be on several lines: what is written is these three, each once
    expect(texts.join("").replace(/\s|…/g, "").length).toBeLessThanOrEqual(
      bare(names.join("")).length,
    );
    for (const text of texts)
      expect(names.some((name) => bare(name).includes(bare(text)))).toBe(true);
  },
);

test.each(["off", "pills"] as const)(
  "labels %s move no node and no view from where plain has them",
  (way) => {
    for (const [, data, view] of CASES.slice(0, 5)) {
      const [plain, other] = (["plain", way] as const).map((now) => {
        const whole = wholeView(data, { view: VIEWS[view], way: now });
        const drawn = whole.drawnLabels().filter(({ does }) => does !== "fill");
        return { drawn, scale: whole.scale, dots: whole.dots() };
      });
      // The way is another one
      expect(other.drawn).not.toEqual(plain.drawn);
      expect(other.scale).toBe(plain.scale);
      expect(other.dots).toEqual(plain.dots);
    }
  },
);
