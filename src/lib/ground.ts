// What the drawing stands on, and which side of a colour for light and dark is seen there.
import {
  BLACK,
  channelsOf,
  contrast,
  mixed,
  readOn,
  WHITE,
  type Rgb,
} from "./colours.js";
import type { GraphColor } from "./types.ts";

/** Whether dark lines are seen better on what the graph is drawn on, or light ones */
export type Ground = "light" | "dark";

// What a page that shows through is taken for, by the labels that are to be read on it
const DARK: Rgb = [24, 24, 24];

export const rgbOf = ([red, green, blue]: readonly number[]): Rgb => [
  red,
  green,
  blue,
];
const alphaOf = (channels: readonly number[]) =>
  channels.length === 0 ? 0 : (channels[3] ?? 1);
export const isColor = (color: string) => alphaOf(channelsOf(color)) > 0;
/** A colour as it is seen on a ground */
export const over = (color: string, ground: Rgb): Rgb => {
  const channels = channelsOf(color);
  const alpha = alphaOf(channels);
  return alpha === 0 ? ground : mixed(rgbOf(channels), ground, alpha);
};

/** What the graph is drawn on, and what its names have: colours that cover */
export interface Page {
  readonly drawing: Rgb;
  readonly label: Rgb;
}

/** Of the colours as a browser computes them. A drawing that lets the page through is over what its names are read on */
export function pageOf({
  label,
  drawing,
}: {
  readonly label: string;
  readonly drawing: string;
}): Page {
  const behind = readOn(rgbOf(channelsOf(label)), [WHITE, DARK]);
  const ground = over(drawing, behind);
  return { drawing: ground, label: over(label, ground) };
}

export const groundOf = ({ drawing }: Page): Ground =>
  contrast(drawing, WHITE) < contrast(drawing, BLACK) ? "light" : "dark";

/** Answers with the ground of an element's surface each time it is asked. Its colours are read again once they are others */
export function groundIn(element: Element): () => Ground {
  const style = getComputedStyle(element);
  let last: string | undefined;
  let ground: Ground = "light";
  return () => {
    const { color: label, backgroundColor: drawing } = style;
    const now = `${label} ${drawing}`;
    if (now !== last) ground = groundOf(pageOf({ label, drawing }));
    last = now;
    return ground;
  };
}

/** A style with one colour in place of each pair */
export type Sided<Style> = {
  readonly [Field in keyof Style]: GraphColor extends Style[Field]
    ? string
    : Style[Field];
};

type Colored = Partial<Record<"color" | "borderColor", GraphColor>>;
const COLOURS = ["color", "borderColor"] as const;

/** The style as it is on this ground: itself where it has no pair */
export function sideOf<Style extends object>(
  style: Style,
  ground: Ground,
): Sided<Style> {
  let sided: Colored = style;
  for (const field of COLOURS) {
    const color = sided[field];
    if (typeof color === "object") sided = { ...sided, [field]: color[ground] };
  }
  return sided as Sided<Style>;
}

/** Whether another ground would have another colour */
export const hasPair = (style: object): boolean =>
  COLOURS.some((field) => typeof (style as Colored)[field] === "object");
