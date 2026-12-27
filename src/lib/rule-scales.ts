// From one range to another: a number becomes a size, a width or a colour.
import { channelsOf } from "./colours.js";
import { isShort } from "./data.js";
import { sideOf, type Ground } from "./ground.js";
import { THINNEST } from "./style-fields.js";
import type { GraphColor } from "./types.ts";

export type Ends<One> = readonly [One, One];

export const isDomain = (
  ends: unknown[] | undefined,
): ends is [number, number] =>
  ends?.length === 2 &&
  ends.every(Number.isFinite) &&
  Number.isFinite((ends[1] as number) - (ends[0] as number));

const NUMBER = /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i;
const isNumber = (text: string) => isShort(text) && NUMBER.test(text);
/** A number, or a text that is written as one; undefined for all else */
export function numberIn(value: unknown): number | undefined {
  if (typeof value === "string")
    return isNumber(value) ? Number(value) : undefined;
  return typeof value === "number" || typeof value === "bigint"
    ? Number(value)
    : undefined;
}

/** Beyond the ends it is the end, and where both are one the first */
export const shareOf = (at: number, [from, to]: Ends<number>): number =>
  from === to ? 0 : Math.min(1, Math.max(0, (at - from) / (to - from)));

const between = ([a, b]: Ends<number>, share: number): number =>
  a * (1 - share) + b * share;

// Between 0 and what is seen at all there is no size that can be drawn
const sizeAt = (ends: Ends<number>, share: number): number => {
  const size = between(ends, share);
  return size === 0 ? 0 : Math.min(Math.max(...ends), Math.max(THINNEST, size));
};

function colorBetween(ends: Ends<string>): (share: number) => string {
  const [a, b] = ends.map(channelsOf);
  return (share) => {
    const [red, green, blue] = [0, 1, 2].map((i) =>
      Math.round(between([a[i], b[i]], share)),
    );
    const alpha = between([a[3] ?? 1, b[3] ?? 1], share);
    return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(3)})`;
  };
}

// A pair at either end makes a pair of what is between, each side of its own
function paintBetween(ends: Ends<GraphColor>): (share: number) => GraphColor {
  const on = (ground: Ground) =>
    colorBetween(ends.map((color) => sideOf({ color }, ground).color) as never);
  const [light, dark] = [on("light"), on("dark")];
  return ends.some((end) => typeof end === "object")
    ? (share) => ({ light: light(share), dark: dark(share) })
    : light;
}

const sizeBetween = (ends: Ends<number>) => (share: number) =>
  sizeAt(ends, share);

/** The fields of a style that can be on a scale */
export const SCALES: Readonly<
  Record<string, typeof sizeBetween | typeof paintBetween>
> = { size: sizeBetween, width: sizeBetween, color: paintBetween };
