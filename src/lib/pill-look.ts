// The colours of the pills that names stand on.
import {
  apart,
  BLACK,
  channelsOf,
  contrast,
  mixed,
  readOn,
  WHITE,
  written,
  type Rgb,
} from "./colours.js";

/** What the stylesheets say, as the browser computes it. A token that is not set is transparent */
export interface Tokens {
  readonly label: string;
  readonly drawing: string;
  readonly pill: string;
  readonly text: string;
}

export interface PillLook {
  readonly ground: string;
  readonly border: string;
  readonly letters: string;
}

// How much of the node's colour is in the ground and in the border; and of the labels', where that would not be seen
const ON_LIGHT = { tint: [0.14, 0.55], grey: [0.09, 0.45] };
const ON_DARK = { tint: [0.22, 0.6], grey: [0.14, 0.4] };
// What a page that shows through is taken for, by the labels that are to be read on it
const DARK: Rgb = [24, 24, 24];
// From so much contrast on a border is seen
const SEEN = 1.5;
// A ground that is nowhere further from the drawing, of 255, is no tint
const NEAR = 10;
// What letters need to be read (WCAG 1.4.3)
const READ = 4.5;

const rgbOf = ([red, green, blue]: readonly number[]): Rgb => [
  red,
  green,
  blue,
];
const alphaOf = (channels: readonly number[]) =>
  channels.length === 0 ? 0 : (channels[3] ?? 1);
const isColor = (color: string) => alphaOf(channelsOf(color)) > 0;
const over = (color: string, ground: Rgb): Rgb => {
  const channels = channelsOf(color);
  const alpha = alphaOf(channels);
  return alpha === 0 ? ground : mixed(rgbOf(channels), ground, alpha);
};

const look = (ground: Rgb, border: Rgb, letters: Rgb): PillLook => ({
  ground: written(ground),
  border: written(border),
  letters: written(letters),
});

/** What is under the pills, and what is written there: the colours of the drawing and of its labels */
interface Page {
  readonly drawing: Rgb;
  readonly label: Rgb;
}

function pageOf({ label, drawing }: Tokens): Page {
  const behind = readOn(rgbOf(channelsOf(label)), [WHITE, DARK]);
  const ground = over(drawing, behind);
  return { drawing: ground, label: over(label, ground) };
}

const isLight = ({ drawing }: Page) =>
  contrast(drawing, WHITE) < contrast(drawing, BLACK);

// Of a colour on the drawing as much as the letters leave: where they are hardly read on it nothing
function groundOf(color: Rgb, share: number, { drawing, label }: Page): Rgb {
  const needed = Math.min(READ, contrast(label, drawing));
  const shares = Array.from({ length: 10 }, (_, i) => share * 0.7 ** i);
  const grounds = shares.map((least) => mixed(color, drawing, least));
  return grounds.find((ground) => contrast(label, ground) >= needed) ?? drawing;
}

// Its colour, with as much of the letters' as it takes to be seen beside the drawing
function borderOf(color: Rgb, { drawing, label }: Page): Rgb {
  const borders = [0, 0.1, 0.2, 0.3, 0.4].map((least) =>
    mixed(label, color, least),
  );
  return (
    borders.find((border) => contrast(border, drawing) >= SEEN) ?? borders[4]
  );
}

// Of the colour of a node
const tintedOn = (page: Page) => (color: string) => {
  const { drawing, label } = page;
  const { tint, grey } = isLight(page) ? ON_LIGHT : ON_DARK;
  const full = over(color, drawing);
  const isOther = apart(mixed(full, drawing, tint[0]), drawing) >= NEAR;
  const [of, [ground, border]] = isOther ? [full, tint] : [label, grey];
  return look(
    groundOf(of, ground, page),
    borderOf(mixed(of, drawing, border), page),
    label,
  );
};

// Of the application's own ground, on which black or white is read if it does not say what is written there
function ownOn({ pill, text }: Tokens, { drawing }: Page): PillLook {
  const ground = over(pill, drawing);
  const letters = isColor(text)
    ? over(text, ground)
    : readOn(ground, [BLACK, WHITE]);
  return look(ground, mixed(letters, ground, 0.4), letters);
}

// Turned round, but where the application's own pills look like that already
function strongOn(tokens: Tokens, { drawing, label }: Page): PillLook {
  const isLike =
    isColor(tokens.pill) && contrast(over(tokens.pill, drawing), label) < SEEN;
  return isLike ? look(drawing, label, label) : look(label, label, drawing);
}

function looksFrom(tokens: Tokens) {
  const page = pageOf(tokens);
  const strong = strongOn(tokens, page);
  // Letters of the application's own stand on the tints too
  const letters = isColor(tokens.text)
    ? over(tokens.text, page.drawing)
    : page.label;
  if (!isColor(tokens.pill))
    return { strong, rest: tintedOn({ ...page, label: letters }) };
  const own = ownOn(tokens, page);
  return { strong, rest: () => own };
}

/** Answers with the look of a pill, by its node's colour: worked out once for each, until a token is another one */
export function pillLooks() {
  let key = "";
  let now: ReturnType<typeof looksFrom> | undefined;
  let known = new Map<string, PillLook>();
  return {
    /** To be called before each drawing */
    take(tokens: Tokens): void {
      const next = Object.values(tokens).join(" ");
      if (next === key) return;
      key = next;
      known = new Map();
      now = looksFrom(tokens);
    },
    rest(color: string): PillLook {
      const there = known.get(color) ?? now!.rest(color);
      known.set(color, there);
      return there;
    },
    strong: (): PillLook => now!.strong,
  };
}
