// How a name is broken into the lines of a box: at white space, on at most three, what is over cut with an ellipsis.
const MOST_LINES = 3;

export interface Broken {
  readonly lines: readonly string[];
  readonly isCut: boolean;
}

// How many words from `from` on stand on one line, which has one at least
function onOne(
  words: readonly string[],
  from: number,
  width: (text: string) => number,
  most: number,
): string {
  let line = words[from];
  for (let next = from + 1; next < words.length; next += 1) {
    const longer = `${line} ${words[next]}`;
    if (width(longer) > most) break;
    line = longer;
  }
  return line;
}

// Each line as full as may be, and the last with all that is left
function filled(
  words: readonly string[],
  width: (text: string) => number,
  most: number,
): string[] {
  const lines: string[] = [];
  let next = 0;
  while (next < words.length && lines.length < MOST_LINES - 1) {
    const line = onOne(words, next, width, most);
    next += line.split(" ").length;
    lines.push(line);
  }
  if (next < words.length) lines.push(words.slice(next).join(" "));
  return lines;
}

/** `cut` answers with as much of a text as fits into `most` pixels, between two characters, with an ellipsis */
export function broken(
  text: string,
  width: (text: string) => number,
  cut: (text: string, most: number) => string,
  most: number,
): Broken {
  const words = text.split(/\s+/).filter((word) => word !== "");
  const lines: string[] = [];
  let isCut = false;
  const put = (line: string) => {
    const written = width(line) <= most ? line : cut(line, most);
    isCut ||= written !== line;
    lines.push(written);
  };
  for (const line of filled(words, width, most)) put(line);
  return { lines, isCut };
}
