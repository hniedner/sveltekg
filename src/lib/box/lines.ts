// How a name is broken into the lines of a box: at white space, and a word that is wider than a line within itself. Only
// where the look sets a limit, what is over is cut with an ellipsis.

export interface Broken {
  readonly lines: readonly string[];
  readonly isCut: boolean;
}

type Width = (text: string) => number;

// Of what a reader takes for one character, and not of its parts
const characters = new Intl.Segmenter();

// As much of a word as fits, up to its last slash or hyphen there if it has one. At least one character, or it had no end
function partOf(word: string, width: Width, most: number): string {
  let fits = "";
  for (const { segment } of characters.segment(word)) {
    if (fits !== "" && width(fits + segment) > most) break;
    fits += segment;
  }
  const end = Math.max(fits.lastIndexOf("/"), fits.lastIndexOf("-")) + 1;
  return end > 0 ? fits.slice(0, end) : fits;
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

/** `cut` answers with as much of a text as fits into `most` pixels, between two characters, with an ellipsis */
export function broken(
  text: string,
  width: Width,
  cut: (text: string, most: number) => string,
  most: number,
  maxLines = Infinity,
): Broken {
  let words = text.split(/\s+/).filter((word) => word !== "");
  const lines: string[] = [];
  const put = (line: string, left: string[]) => {
    lines.push(line);
    words = left;
  };
  while (words.length > 0 && lines.length < maxLines - 1)
    put(...next(words, width, most));
  // On the last line that it may have
  const last = words.join(" ");
  const isCut = width(last) > most;
  if (last !== "") put(isCut ? cut(last, most) : last, []);
  return { lines, isCut };
}
