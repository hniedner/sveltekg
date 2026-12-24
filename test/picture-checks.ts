// What is wrong in a picture of a graph, in words: each answers with nothing for a sound one.
import type { Dot, Written } from "./whole-view.ts";

type Point = { readonly x: number; readonly y: number };

export const apartDots = (dots: readonly Dot[]): string[] =>
  dots.flatMap((a, i) =>
    dots
      .slice(i + 1)
      .filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r - 0.01)
      .map((b) => `${a.id} on ${b.id}`),
  );

// A line of a name is higher than its letters: what reaches into that little only is not on the name
const ink = ({ x, y, width, height }: Written) => ({
  left: x,
  right: x + width,
  top: y + 1.5,
  bottom: y + height - 1.5,
});

export function onEachOther(names: readonly Written[]): string[] {
  const boxes = names.map((name) => ({ id: name.id, ...ink(name) }));
  return boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter(
        (b) =>
          a.left < b.right - 0.5 &&
          b.left < a.right - 0.5 &&
          a.top < b.bottom - 0.5 &&
          b.top < a.bottom - 0.5,
      )
      .map((b) => `${a.id} on ${b.id}`),
  );
}

const near = (at: number, least: number, most: number) =>
  Math.max(least, Math.min(at, most));

export const onDots = (
  names: readonly Written[],
  dots: readonly Dot[],
): string[] =>
  names.flatMap((name) => {
    const box = ink(name);
    return dots
      .filter(
        ({ x, y, r }) =>
          Math.hypot(
            x - near(x, box.left, box.right),
            y - near(y, box.top, box.bottom),
          ) <
          r - 0.5,
      )
      .map(({ id }) => `${name.id} on the dot of ${id}`);
  });

function away(point: Point, from: Point, to: Point): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const along = (point.x - from.x) * dx + (point.y - from.y) * dy;
  const share = near(along / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(
    point.x - from.x - share * dx,
    point.y - from.y - share * dy,
  );
}

interface Line {
  readonly source: string;
  readonly target: string;
  readonly through: readonly Point[];
}

/** Lines that run through the dot of a node that they do not join */
export const runThrough = (
  lines: readonly Line[],
  dots: readonly Dot[],
): string[] =>
  lines.flatMap(({ source, target, through }) =>
    dots
      .filter(({ id }) => id !== source && id !== target)
      .filter((dot) =>
        through
          .slice(1)
          .some((to, i) => away(dot, through[i], to) < dot.r - 0.5),
      )
      .map(({ id }) => `${source}>${target} through ${id}`),
  );

const bare = (text: string) => text.replace(/\s+/g, "");

/** Names that are cut to what another is cut to, or says in full */
export function saidTwice(
  names: readonly Written[],
  labels: readonly string[],
): string[] {
  const written = names.map(({ label, lines }) => ({
    label,
    says: bare(lines.join("")),
  }));
  return written
    .filter(({ label, says }) => says !== bare(label))
    .filter(({ label, says }, _, cut) => {
      const read = says.replace(/…$/, "");
      const isAnother = labels.some(
        (other) => other !== label && bare(other) === read,
      );
      return (
        isAnother || cut.some((one) => one.label !== label && one.says === says)
      );
    })
    .map(({ label, says }) => `${label} as ${says}`);
}

/** The lines with a point that is no place, or with an end that is not on the dot of its node */
export function brokenLines(
  lines: readonly {
    readonly source: string;
    readonly target: string;
    readonly through: readonly Point[];
  }[],
  dots: readonly Dot[],
): string[] {
  const at = new Map(dots.map((dot) => [dot.id, dot]));
  const isOn = ({ x, y }: Point, id: string) => {
    const dot = at.get(id)!;
    return Math.hypot(x - dot.x, y - dot.y) < dot.r;
  };
  const isPlace = ({ x, y }: Point) => Number.isFinite(x) && Number.isFinite(y);
  return lines
    .filter(({ source, target, through }) => {
      const isWhole =
        isOn(through[0], source) && isOn(through[through.length - 1], target);
      return !isWhole || !through.every(isPlace);
    })
    .map(({ source, target }) => `${source} to ${target}`);
}
