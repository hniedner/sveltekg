// Colours as numbers: what a browser computes, and what is made of two of them.

/** Red, green and blue, from 0 to 255 */
export type Rgb = readonly [red: number, green: number, blue: number];

export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

const NONE: number[] = [];

// As a browser paints it: a colour in a wider notation, as oklch(), is computed to the same text
function paint(color: string): number[] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) return NONE;
  context.fillStyle = color;
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha / 255];
}

// Asked for each of thousands of lines
const MOST = 500;
const known = new Map<string, number[]>();

function painted(color: string): number[] {
  const before = known.get(color);
  if (before) return before;
  const channels = paint(color);
  if (known.size >= MOST) known.clear();
  if (channels !== NONE) known.set(color, channels);
  return channels;
}

const RGB = /^rgba?\((.*)\)$/is;
const HEX = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

// `#rgb` is short for `#rrggbb`
function inHex(color: string): number[] {
  const digits = color.length < 6 ? color.replace(/[\da-f]/gi, "$&$&") : color;
  const [red, green, blue, alpha = 255] = digits
    .match(/[\da-f]{2}/gi)!
    .map((two) => parseInt(two, 16));
  return [red, green, blue, alpha / 255];
}

const inRgb = (color: string): number[] | undefined =>
  RGB.exec(color)?.[1]
    .match(/[\d.]+/g)
    ?.map(Number);

/**
 * Of a colour: red, green and blue, and its alpha where it has one. None of no colour, as an element has outside the page
 */
export function channelsOf(color: string): number[] {
  if (color === "") return NONE;
  return HEX.test(color) ? inHex(color) : (inRgb(color) ?? painted(color));
}

/** So much of a colour on another one, as it is then painted */
export const mixed = (color: Rgb, ground: Rgb, share: number): Rgb => {
  const at = (i: 0 | 1 | 2) =>
    Math.round(color[i] * share + ground[i] * (1 - share));
  return [at(0), at(1), at(2)];
};

const linear = (channel: number) => {
  const share = channel / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
};
const lightOf = ([red, green, blue]: Rgb) =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

/** Of two colours, as WCAG reckons it: from 1 to 21 */
export function contrast(a: Rgb, b: Rgb): number {
  const [one, other] = [lightOf(a), lightOf(b)];
  return (Math.max(one, other) + 0.05) / (Math.min(one, other) + 0.05);
}

/** How far two colours are apart, in the channel where that is most */
export const apart = (a: Rgb, b: Rgb): number =>
  Math.max(...a.map((channel, i) => Math.abs(channel - b[i])));

/** The one of them that is read best on this ground */
export const readOn = (ground: Rgb, colors: readonly Rgb[]): Rgb =>
  colors.reduce((best, one) =>
    contrast(one, ground) > contrast(best, ground) ? one : best,
  );

export const written = (color: Rgb): string => `rgb(${color.join(", ")})`;
