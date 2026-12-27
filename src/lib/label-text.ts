// How much of a label is written.
import { inOrder } from "./text-order.js";

/** The largest width of a label, in pixels */
export const WIDEST = 200;
/** How far the ground of a label reaches beside its text, in pixels */
export const BEYOND = 3;

const LONGEST = 200;
// So much of a text is looked at
const READ = 1000;
// Not half of a character of two code units
const HALF = /[\uD800-\uDBFF]$/;

/** As much of a label as is read at all: it stands at each of the records that have it */
export const kept = (label: string): string =>
  inOrder(
    label.length > READ ? `${label.slice(0, READ).replace(HALF, "")}…` : label,
  );

// What a font shows nothing of, whatever it stands between
const UNSEEN = /[\p{Default_Ignorable_Code_Point}\uFFF9-\uFFFB]/gu;
const SPACES = /[\p{Z}\p{Cc}\u2800]+/gu;
const BEFORE =
  /^[\p{Default_Ignorable_Code_Point}\uFFF9-\uFFFB\p{Z}\p{Cc}\u2800]+/u;

/**
 * As much of a label as is ever drawn and measured: by mistake it can be a whole text, or in unchecked data a number or
 * missing
 */
export function written(label: string | null | undefined): string {
  const whole = String(label ?? "");
  if (whole.length <= LONGEST) return inOrder(whole);
  // A reader sees none of what may stand before it
  const text = whole.slice(0, READ).replace(BEFORE, "");
  return inOrder(
    text.length > LONGEST
      ? `${text.slice(0, LONGEST - 1).replace(HALF, "")}…`
      : text,
  );
}

/** What a reader sees of the beginning of a label: empty where that is nothing, and the same for labels that look the same */
export const seenIn = (label: string | null | undefined): string =>
  String(label ?? "")
    .slice(0, READ)
    .replace(UNSEEN, "")
    .replace(SPACES, " ")
    .trim();

// To put a character's accents in order takes the square of their number, and data may hold any number of them. Unicode
// has no text with more than thirty in its safe form (UAX 15)
const MARKS = /(\p{M}{30})\p{M}+/gu;
/** To be called before a text is normalized */
export const fewMarks = (text: string): string => text.replace(MARKS, "$1");

/** As `seenIn`, and the same too where a letter with its accent is made up otherwise */
export const looksOf = (label: string | null | undefined): string =>
  fewMarks(seenIn(label)).normalize();

// Of what a reader takes for one character, and not of its parts
const characters = new Intl.Segmenter();

/** The label, or as much of its beginning as fits into `most` pixels with an ellipsis. `width` measures a text */
export function shorten(
  label: string,
  width: (text: string) => number,
  most = WIDEST,
): string {
  if (width(label) <= most) return label;
  const parts = Array.from(characters.segment(label), ({ segment }) => segment);
  const cut = (count: number) => `${parts.slice(0, count).join("")}…`;
  let fits = 0;
  let wide = parts.length;
  while (wide - fits > 1) {
    const half = Math.floor((fits + wide) / 2);
    if (width(cut(half)) <= most) fits = half;
    else wide = half;
  }
  return cut(fits);
}
