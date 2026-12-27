import { knownAs } from "./data.js";
import type { Place } from "./layout/place.ts";
import { BEYOND, shorten } from "./label-text.js";
import type { Spot } from "./names/spots.ts";
import { pillLooks, type PillLook } from "./pill-look.js";

// Of a line of text, in heights of its font
const LINE = 1.2;
// Of the outline, half of which lies outside of the letters, in pixels
const OUTLINE = 3;

/** What a text stands on: nothing, a plate that covers what is under it, or a pill, which may be turned round */
export type Under = "nothing" | "plate" | "pill" | "strong pill";

// The corners of a pill, in pixels, and how much less high it is than its lines, which leave more free than letters need
const ROUND = 5;
const LESS = 0.14;
// Over or under its node it stands at that end of its lines which is nearer to the node, y downwards
const NEARER: Record<string, number> = { above: LESS / 2, below: -LESS / 2 };
// How far a pill reaches beside its letters, in pixels. Beside its node the name is so much further away than a plain one
// that as much is free between the two as there: no name has less room for it, and none is lost
const PILL = 4;
const AWAY: Record<string, number> = {
  right: PILL - BEYOND,
  left: BEYOND - PILL,
};
// Of its border and that of an edge's label, in pixels
const BORDER = 1;
/** The properties by which the element for tokens has what no text uses there: the ground of pills and their letters */
export const TOKENS = {
  "--skg-pill": "outline-color",
  "--skg-pill-text": "text-decoration-color",
} as const;
// As the browser computes the colour, and nothing where the token is not set
const tokenIn = (style: CSSStyleDeclaration, token: keyof typeof TOKENS) =>
  style.getPropertyValue(token).trim() && style.getPropertyValue(TOKENS[token]);
// Beside the label of an edge
const BESIDE = 5;

// Apart from what is around it, a text has the direction of its own letters: else the page's puts the full stop or the
// ellipsis of an Arabic label where it begins
const apart = (text: string) => `\u2068${text}\u2069`;

// How much of what a line leaves free is before it
const SHARE: Record<string, number> = {
  right: 0,
  left: 1,
  above: 0.5,
  below: 0.5,
};

/** Of a spot, what is written there */
type Written = Pick<Spot, "lines" | "side" | "w" | "h">;

interface Sides {
  readonly width: number;
  readonly height: number;
}

const remembered = <Answer>(ask: (text: string) => Answer) => {
  let known = new Map<string, Answer>();
  let before = known;
  return {
    of(this: void, text: string): Answer {
      const key = knownAs(text);
      const there = known.get(key) ?? before.get(key);
      if (there !== undefined) return there;
      const answer = ask(text);
      known.set(key, answer);
      return answer;
    },
    /** What is known now stays until the next time */
    age: () => ([before, known] = [known, new Map<string, Answer>()]),
    forget: () => (before = known = new Map<string, Answer>()),
  };
};

// As large as the element, with the pixels of the screen
function cover(
  canvas: HTMLCanvasElement,
  { width, height }: Sides,
  ratio: number,
): void {
  const sides = [Math.round(width * ratio), Math.round(height * ratio)];
  // Setting a side has the browser make the canvas anew, also where it stays the same
  if (canvas.width !== sides[0]) canvas.width = sides[0];
  if (canvas.height !== sides[1]) canvas.height = sides[1];
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
}

/** Measures names in the element's font, in pixels: a text, a line of it and its letters */
export type Ruler = Pick<Pen, "width" | "height" | "font">;

/** Writes on a canvas that covers `element`, in the font and the colours that the stylesheets give the element */
export class Pen {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  /** It follows the element */
  readonly #style: CSSStyleDeclaration;
  readonly #tokens: CSSStyleDeclaration;
  readonly #looks = pillLooks();
  // The colours of the letters and of what is under them, read once for each picture
  #letters = "";
  #ground = "";
  readonly #measure = (text: string) =>
    this.#context.measureText(apart(text)).width;
  readonly #widths = remembered(this.#measure);
  // Of an edge's label, which is told from a name by its slant
  readonly #slanted = remembered((text) => {
    this.#context.save();
    this.#context.font = this.#slantedFont;
    const width = this.#measure(text);
    this.#context.restore();
    return width;
  });
  // Names are cut to the same twice: when room is made for them, and for the picture
  readonly #cuts = new Map<string, string>();
  // The font, and what else its widths go by
  #taken = "";
  #slantedFont = "";
  #height = 0;

  /** `tokens`: has the colours of pills, by the properties of `TOKENS` */
  constructor(
    canvas: HTMLCanvasElement,
    element: HTMLElement,
    tokens = element,
  ) {
    this.#canvas = canvas;
    this.#context = canvas.getContext("2d")!;
    this.#style = getComputedStyle(element);
    this.#tokens = getComputedStyle(tokens);
  }

  /** Of a text, in pixels */
  readonly width = (text: string): number => this.#widths.of(text);
  readonly slantedWidth = (text: string): number => this.#slanted.of(text);

  /** Of a line, in pixels */
  get height(): number {
    return this.#height;
  }

  /** As much of a text as fits into a width. What is tried on the way there is not remembered */
  readonly cut = (text: string, most: number): string => {
    const asked = `${most} ${text}`;
    const cut = this.#cuts.get(asked) ?? shorten(text, this.#measure, most);
    this.#cuts.set(asked, cut);
    return cut;
  };

  #forgetOwn(): void {
    this.#slanted.forget();
    this.#cuts.clear();
  }

  /** The texts are to be measured anew */
  forget(): void {
    this.#widths.forget();
    this.#forgetOwn();
  }

  /** Another graph is drawn: what was measured since the last one, as for its layout, is good for it, and for no other */
  next(): void {
    this.#widths.age();
    this.#forgetOwn();
  }

  clear(): void {
    this.#context.resetTransform();
    this.#context.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
  }

  /** An empty canvas of this size. Answers whether the font is another one than before */
  begin(sides: Sides): boolean {
    const ratio = window.devicePixelRatio;
    const context = this.#context;
    cover(this.#canvas, sides, ratio);
    this.clear();
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.lineJoin = "round";
    context.lineWidth = OUTLINE;
    this.#takeColors();
    return this.takeFont();
  }

  #takeColors(): void {
    this.#letters = this.#style.color;
    this.#ground = this.#style.backgroundColor;
    this.#looks.take({
      label: this.#letters,
      drawing: this.#ground,
      pill: tokenIn(this.#tokens, "--skg-pill"),
      text: tokenIn(this.#tokens, "--skg-pill-text"),
    });
  }

  /** Of the element, as it is by now, in its language and spacing. Answers whether it is another one than before */
  takeFont(): boolean {
    const { fontStyle, fontWeight, fontSize, fontFamily, letterSpacing } =
      this.#style;
    const font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    this.#context.font = font;
    const language = this.#canvas.closest("[lang]")?.getAttribute("lang");
    const taken = `${font} ${letterSpacing} ${language}`;
    if (taken === this.#taken) return false;
    this.#taken = taken;
    this.#slantedFont = `italic ${fontWeight} ${fontSize} ${fontFamily}`;
    this.#height = LINE * parseFloat(fontSize);
    this.forget();
    return true;
  }

  /** Of the letters, in pixels */
  get font(): number {
    return this.#height / LINE;
  }

  /**
   * A name of one or more lines, with its middle at a place. Beside its node the lines begin or end at the node, whose
   * colour a pill has
   */
  block(
    { lines, side, w, h }: Written,
    at: Place,
    under: Under,
    { share = 1, color = "" }: { share?: number; color?: string } = {},
  ): void {
    this.#context.save();
    this.#context.translate(at.x, at.y);
    this.#context.scale(share, share);
    const [aside] = side.split(" ");
    this.#under({ w, h }, under, aside, color);
    lines.forEach((line, index) => {
      const free = w - this.width(line);
      const from = -w / 2 + free * SHARE[aside];
      const down = (index - (lines.length - 1) / 2) * this.#height;
      this.#ink(line, from, down);
    });
    this.#context.restore();
  }

  // What a name stands on, and the colours of the letters that come there
  #under(
    { w, h }: Pick<Written, "w" | "h">,
    under: Under,
    aside: string,
    color: string,
  ): void {
    if (under === "plate") this.#plate(w + 2 * BEYOND, h);
    this.#inkAsUsual();
    if (!under.endsWith("pill")) return;
    this.#context.translate(
      AWAY[aside] ?? 0,
      (NEARER[aside] ?? 0) * this.#height,
    );
    const looks = this.#looks;
    this.#pill(w, h, under === "pill" ? looks.rest(color) : looks.strong());
  }

  // The outline has the colour of what is under the letters
  #inkAsUsual(): void {
    this.#context.strokeStyle = this.#ground;
    this.#context.fillStyle = this.#letters;
  }

  // Its middle where the canvas begins
  #plate(width: number, height: number): void {
    this.#context.fillStyle = this.#ground;
    this.#context.fillRect(-width / 2, -height / 2, width, height);
  }

  // The letters after it are in its colours, until the context is restored
  #pill(w: number, h: number, look: PillLook): void {
    const context = this.#context;
    const [width, height] = [w + 2 * PILL, h - LESS * this.#height];
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, ROUND);
    context.fillStyle = look.ground;
    context.fill();
    context.lineWidth = BORDER;
    context.strokeStyle = look.border;
    context.stroke();
    context.lineWidth = OUTLINE;
    context.strokeStyle = look.ground;
    context.fillStyle = look.letters;
  }

  #ink(text: string, x: number, y: number): void {
    const context = this.#context;
    context.strokeText(apart(text), x, y);
    context.fillText(apart(text), x, y);
  }

  /** As much of a line of an edge's label as fits into a width with its ground */
  readonly cutTag = (line: string, most: number): string =>
    shorten(line, this.slantedWidth, most - 2 * BESIDE);

  /** How large the label of an edge is on these lines */
  tagOf(lines: readonly string[]): Sides {
    const width = Math.max(...lines.map(this.slantedWidth)) + 2 * BESIDE;
    return { width, height: lines.length * this.#height + BEYOND };
  }

  /** The label of an edge with its middle at a place: slanted, on a ground with square corners */
  tag(lines: readonly string[], { x, y }: Place): void {
    const context = this.#context;
    const { width, height } = this.tagOf(lines);
    context.save();
    context.translate(x, y);
    this.#plate(width, height);
    this.#inkAsUsual();
    context.font = this.#slantedFont;
    lines.forEach((line, index) => {
      const down = (index - (lines.length - 1) / 2) * this.#height;
      this.#ink(line, -this.slantedWidth(line) / 2, down);
    });
    context.lineWidth = BORDER;
    context.strokeStyle = this.#letters;
    // The letters' outline has round corners, this border has none
    context.lineJoin = "miter";
    context.strokeRect(-width / 2, -height / 2, width, height);
    context.restore();
  }
}
