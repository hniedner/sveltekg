// What the drawing stands on, and which side of a colour for light and dark is seen there.
import { channelsOf, mixed, readOn, WHITE, type Rgb } from "./colours.js";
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

// Light is what is brighter than the middle grey, of 255, by the usual weights of the channels. On a strong colour or a
// middle grey light lines are seen better than dark ones, though black is read better there than white
const BRIGHT = 128;

export function groundOf({ drawing: [red, green, blue] }: Page): Ground {
  const brightness = 0.299 * red + 0.587 * green + 0.114 * blue;
  return brightness < BRIGHT ? "dark" : "light";
}

/**
 * Answers with an element's surface and its ground each time it is asked. Its colours are read again once they are others
 */
export function pageIn(
  element: Element,
): () => { readonly ground: Ground; readonly surface: Rgb } {
  const style = getComputedStyle(element);
  let last: string | undefined;
  let found: ReturnType<ReturnType<typeof pageIn>> | undefined;
  return () => {
    const { color: label, backgroundColor: drawing } = style;
    const now = `${label} ${drawing}`;
    if (now !== last) {
      const page = pageOf({ label, drawing });
      found = { ground: groundOf(page), surface: page.drawing };
    }
    last = now;
    return found!;
  };
}

/** The ground alone */
export function groundIn(element: Element): () => Ground {
  const page = pageIn(element);
  return () => page().ground;
}

/** A style with one colour in place of each pair */
export type Sided<Style> = {
  readonly [Field in keyof Style]: GraphColor extends Style[Field]
    ? string
    : Style[Field];
};

type Colored = Partial<
  Record<"color" | "borderColor" | "textColor", GraphColor>
>;
const COLOURS = ["color", "borderColor", "textColor"] as const;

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
