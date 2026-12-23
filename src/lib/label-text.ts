// How much of a label is written.

/** The largest width of a label, in pixels */
export const WIDEST = 200;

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
