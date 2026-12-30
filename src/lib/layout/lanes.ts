// The lanes of lines that go round a column, one beside the other: of a folded hierarchy and a folded radial layout.

/** A line beside rows, from the upper of its two to the lower */
export interface Span {
  readonly key: string;
  readonly from: number;
  readonly to: number;
}

// Beyond so many lanes nobody follows a line, and to look for a free one for each takes the square of the lines
const MOST = 500;

/**
 * Lines that have a part of the way in common are beside each other, a shorter one nearer: by lane, their keys. Those for
 * which so many lanes are not enough lie over each other in the outermost
 */
export function lanesFor(spans: readonly Span[]): string[][] {
  const lanes: Span[][] = [];
  const long = ({ from, to }: Span) => to - from;
  for (const span of [...spans].sort((a, b) => long(a) - long(b))) {
    const isFree = (lane: readonly Span[]) =>
      lane.every(({ from, to }) => to < span.from || from > span.to);
    const free = lanes.find(isFree) ?? lanes[MOST - 1];
    if (free) free.push(span);
    else lanes.push([span]);
  }
  return lanes.map((lane) => lane.map(({ key }) => key));
}
