// The rings of an SVG path as points, to measure what it draws. Only what the package writes: absolute commands, and
// round arcs that turn right by at most half a circle. Anything else throws.
export type Point = readonly [x: number, y: number];
export type Ring = readonly Point[];

const COUNTS: Readonly<Record<string, number>> = {
  M: 2,
  L: 2,
  H: 1,
  V: 1,
  A: 7,
};
const STEPS = 32;

function arc([x, y]: Point, args: readonly number[]): Point[] {
  const [rx, ry, turn, large, sweep, toX, toY] = args;
  if (rx !== ry || turn !== 0 || large !== 0 || sweep !== 1)
    throw new Error(`no such arc: ${args.join(" ")}`);
  const [dx, dy] = [(toX - x) / 2, (toY - y) / 2];
  const half = Math.hypot(dx, dy);
  if (half === 0) return [];
  // A radius that is too short for the way grows, as in a browser
  const r = Math.max(rx, half);
  const off = Math.sqrt(r * r - half * half) / half;
  const middle: Point = [x + dx - dy * off, y + dy + dx * off];
  const from = Math.atan2(y - middle[1], x - middle[0]);
  const by = 2 * Math.asin(half / r);
  return Array.from({ length: STEPS }, (_, i) => {
    const at = from + (by * (i + 1)) / STEPS;
    return [middle[0] + r * Math.cos(at), middle[1] + r * Math.sin(at)];
  });
}

function step(command: string, args: readonly number[], at: Point): Point[] {
  if (command === "H") return [[args[0], at[1]]];
  if (command === "V") return [[at[0], args[0]]];
  if (command === "A") return arc(at, args);
  return [[args[0], args[1]]];
}

function numbers(command: string, text: string): number[] {
  const args = text.split(" ").map(Number);
  if (args.length !== COUNTS[command] || !args.every(Number.isFinite))
    throw new Error(`no such command: ${command}${text}`);
  return args;
}

const isSame = (a: Point, b: Point) =>
  Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9;

function ringOf(text: string): Ring {
  if (!/^M[^MZ]*$/.test(text)) throw new Error(`no such ring: ${text}`);
  const points: Point[] = [];
  for (const [, command, args] of text.matchAll(/([A-Za-z])([^A-Za-z]*)/g))
    points.push(...step(command, numbers(command, args), points.at(-1)!));
  // Each point once, the last one too where it is the first again
  return points.filter((point, i) => !isSame(point, points.at(i - 1)!));
}

export function ringsOf(path: string): Ring[] {
  if (!path.endsWith("Z")) throw new Error(`not closed: ${path}`);
  return path.slice(0, -1).split("Z").map(ringOf);
}

const sides = (ring: Ring) =>
  ring.map((point, i) => [point, ring[(i + 1) % ring.length]] as const);

export const lengths = (ring: Ring): number[] =>
  sides(ring).map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));

export const area = (ring: Ring): number =>
  Math.abs(
    sides(ring).reduce((sum, [a, b]) => sum + a[0] * b[1] - b[0] * a[1], 0),
  ) / 2;

/** How far each side, or the line it is on, is from 0,0 */
export const apart = (ring: Ring): number[] =>
  sides(ring).map(
    ([a, b]) =>
      Math.abs(a[0] * b[1] - b[0] * a[1]) /
      Math.hypot(b[0] - a[0], b[1] - a[1]),
  );

export function boxOf(ring: Ring) {
  const [xs, ys] = [ring.map(([x]) => x), ring.map(([, y]) => y)];
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
}

/** The two ends of each stroke of an open path, which has one straight line after each `M`: another path throws */
export function segmentsOf(path: string): [from: Point, to: Point][] {
  return path
    .split(/(?=M)/)
    .filter((part) => part.trim())
    .map((part) => {
      const ring = ringOf(part.trim());
      if (ring.length !== 2) throw new Error(`no such stroke: ${part}`);
      return [ring[0], ring[1]];
    });
}
