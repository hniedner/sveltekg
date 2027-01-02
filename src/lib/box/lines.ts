// How a name is broken into the lines of a box: at white space, and a word that is wider than a line within itself. Only
// where the look sets a limit, what is over is cut with an ellipsis.

export interface Broken {
  readonly lines: readonly string[];
  readonly isCut: boolean;
}

type Width = (text: string) => number;

// Of what a reader takes for one character, and not of its parts
const characters = new Intl.Segmenter();

// Where its characters end, up to the first of them that is found to have no room, or a little further. A line has room
// for few of the characters that a word may have
function endsOf(word: string, width: Width, most: number): number[] {
  const ends: number[] = [];
  for (const { index, segment } of characters.segment(word)) {
    ends.push(index + segment.length);
    const isPower = (ends.length & (ends.length - 1)) === 0;
    if (isPower && width(word.slice(0, ends.at(-1))) > most) break;
  }
  return ends;
}

const ONLY_ENDS = /^[/-]*$/;

// As much as fits of a word that is wider than a line: up to its last slash or hyphen there, if it has one after other
// characters. It is one character at least
function partOf(word: string, width: Width, most: number): string {
  const ends = endsOf(word, width, most);
  let fits = 1;
  let wide = ends.length;
  while (wide - fits > 1) {
    const half = Math.floor((fits + wide) / 2);
    if (width(word.slice(0, ends[half - 1])) <= most) fits = half;
    else wide = half;
  }
  const isGood = (end: number, i: number) => {
    const before = word.slice(0, ends[i - 1] ?? 0);
    const last = word.slice(before.length, end);
    return (last === "/" || last === "-") && !ONLY_ENDS.test(before);
  };
  const there = ends.slice(0, fits);
  return word.slice(0, there.findLast(isGood) ?? there.at(-1));
}

// As many words as stand on one line, which has one at least
function onOne(words: readonly string[], width: Width, most: number): number {
  let count = 1;
  while (
    count < words.length &&
    width(words.slice(0, count + 1).join(" ")) <= most
  )
    count += 1;
  return count;
}

// The next line, and the words that are left for those after it
function next(
  words: readonly string[],
  width: Width,
  most: number,
): [string, string[]] {
  const [word] = words;
  if (width(word) > most) {
    const part = partOf(word, width, most);
    const left = word.slice(part.length);
    return [part, [...(left === "" ? [] : [left]), ...words.slice(1)]];
  }
  const count = onOne(words, width, most);
  return [words.slice(0, count).join(" "), words.slice(count)];
}

/**
 * `cut` answers with as much of a text as fits into `most` pixels, between two characters, with an ellipsis. Without
 * `maxLines` nothing is cut
 */
export function broken(
  text: string,
  width: Width,
  cut: (text: string, most: number) => string,
  most: number,
  maxLines: number | undefined,
): Broken {
  const lines: string[] = [];
  let words = text.split(/\s+/).filter((word) => word !== "");
  while (words.length > 0) {
    const all = words.join(" ");
    if (lines.length + 1 === maxLines && width(all) > most)
      return { lines: [...lines, cut(all, most)], isCut: true };
    const [line, left] = next(words, width, most);
    lines.push(line);
    words = left;
  }
  return { lines, isCut: false };
}
