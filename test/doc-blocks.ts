// The code blocks of README.md and docs/guide.md, taken from the documents as they are now, never copied, and written to
// files that the tests import and type-check.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";

export const ROOT = `${import.meta.dirname}/..`;

export const textOf = (file: string): string =>
  readFileSync(`${ROOT}/${file}`, "utf8");

export interface Block {
  /** The file, the heading it stands under, its language and which of those it is there, from 1 */
  readonly key: string;
  readonly lang: string;
  readonly code: string;
}

// A fence may stand in a list, indented: its lines lose as much
const FENCE = /^( *)```(\w*)$/;

export function blocksOf(file: string): Block[] {
  const blocks: Block[] = [];
  let heading = "";
  let open: { indent: number; lang: string; lines: string[] } | undefined;
  for (const line of textOf(file).split("\n")) {
    if (!open) {
      const fence = FENCE.exec(line);
      if (fence) open = { indent: fence[1].length, lang: fence[2], lines: [] };
      else if (line.startsWith("#")) heading = line.replace(/^#+ /, "");
    } else if (line.trim() === "```") {
      const at = `${file} / ${heading} / ${open.lang}`;
      const nth = blocks.filter(({ key }) => key.startsWith(`${at} `)).length;
      const code = `${open.lines.join("\n")}\n`;
      blocks.push({ key: `${at} ${nth + 1}`, lang: open.lang, code });
      open = undefined;
    } else open.lines.push(line.slice(open.indent));
  }
  return blocks;
}

export const BLOCKS = [...blocksOf("README.md"), ...blocksOf("docs/guide.md")];

export function codeOf(key: string): string {
  const block = BLOCKS.find((one) => one.key === key);
  if (!block) throw new Error(`the documents have no block "${key}"`);
  return block.code;
}

/** Replaces what must be there: an edit that finds nothing would leave a test of the text as it was */
export function edit(code: string, from: string, to: string): string {
  if (!code.includes(from)) throw new Error(`the example lacks "${from}"`);
  return code.replace(from, () => to);
}

/** A new folder under reports/, which git ignores, and in which the package finds itself by its name */
export function folder(name: string): string {
  mkdirSync(`${ROOT}/reports/${name}`, { recursive: true });
  return mkdtempSync(`${ROOT}/reports/${name}/run-`);
}

export function write(dir: string, name: string, code: string): string {
  writeFileSync(`${dir}/${name}`, code);
  return `${dir}/${name}`;
}
