import type { Place } from "./layout/place.ts";
import { BEYOND, shorten } from "./label-text.js";
import type { Spot } from "./names/spots.ts";

// Of a line of text, in heights of its font
const LINE = 1.2;
// Of the outline, half of which lies outside of the letters, in pixels
const OUTLINE = 3;

/** What a text stands on: nothing, a plate that covers what is under it, or a pill, whose border may be strong */
export type Under = "nothing" | "plate" | "pill" | "strong pill";

// The corners of a pill, in pixels, and how much less high it is than its lines, which leave more free than letters need
const ROUND = 4;
const LESS = 0.14;
// Over or under its node it stands at that end of its lines which is nearer to the node, y downwards
const NEARER: Record<string, number> = { above: LESS / 2, below: -LESS / 2 };
// Its border, in the colour of the label: how wide, and how much of that shows
const BORDERS = {
  pill: { width: 1, alpha: 0.3 },
  "strong pill": { width: 1.75, alpha: 1 },
};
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

const remembered = <Answer>(
  ask: (text: string) => Answer,
  known = new Map<string, Answer>(),
) => {
  return {
    of(this: void, text: string): Answer {
      const answer = known.get(text) ?? ask(text);
      known.set(text, answer);
      return answer;
    },
    forget: () => known.clear(),
  };
};

// How wide texts are in the font of an element. A layout measures the names before its graph is drawn, and they are not
// measured again for that
interface Known {
  readonly widths: Map<string, number>;
  font: string;
  /** They are of a graph that is still to be drawn */
  isAhead: boolean;
}
const KNOWN = new WeakMap<HTMLElement, Known>();

function knownIn(element: HTMLElement): Known {
  const fresh = { widths: new Map<string, number>(), font: "", isAhead: false };
  const known = KNOWN.get(element) ?? fresh;
  KNOWN.set(element, known);
  return known;
}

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

/** Writes on a canvas that covers `element`, in the font and the colours that the stylesheets give the element */
export class Pen {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  /** It follows the element */
  readonly #style: CSSStyleDeclaration;
  readonly #measure = (text: string) =>
    this.#context.measureText(apart(text)).width;
  readonly #known: Known;
  readonly #widths: ReturnType<typeof remembered<number>>;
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
  #font = "";
  #slantedFont = "";
  #height = 0;

  constructor(canvas: HTMLCanvasElement, element: HTMLElement) {
    this.#canvas = canvas;
    this.#context = canvas.getContext("2d")!;
    this.#style = getComputedStyle(element);
    this.#known = knownIn(element);
    this.#widths = remembered(this.#measure, this.#known.widths);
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

  /** Texts are measured from now on for a graph that is to be drawn next */
  ahead(): void {
    this.takeFont();
    this.forget();
    this.#known.isAhead = true;
  }

  /** Another graph is drawn: what was measured is forgotten, but for what was so for this one */
  next(): void {
    this.#forgetOwn();
    if (!this.#known.isAhead) this.#widths.forget();
    this.#known.isAhead = false;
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
    context.strokeStyle = this.#style.backgroundColor;
    return this.takeFont();
  }

  /** Of the element, as it is by now. Answers whether it is another one than before */
  takeFont(): boolean {
    const { fontStyle, fontWeight, fontSize, fontFamily } = this.#style;
    const font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    this.#context.font = font;
    if (font === this.#font) return false;
    this.#font = font;
    this.#slantedFont = `italic ${fontWeight} ${fontSize} ${fontFamily}`;
    this.#height = LINE * parseFloat(fontSize);
    this.#forgetOwn();
    if (font !== this.#known.font) this.#widths.forget();
    this.#known.font = font;
    return true;
  }

  /** Of the letters, in pixels */
  get font(): number {
    return this.#height / LINE;
  }

  /** A name of one or more lines, with its middle at a place. Beside its node the lines begin or end at the node */
  block(
    { lines, side, w, h }: Written,
    at: Place,
    under: Under,
    /** Of the size of its letters */
    share = 1,
  ): void {
    this.#context.save();
    this.#context.translate(at.x, at.y);
    this.#context.scale(share, share);
    const [aside] = side.split(" ");
    if (under === "plate") this.#plate(w + 2 * BEYOND, h);
    else if (under !== "nothing") {
      this.#context.translate(0, (NEARER[aside] ?? 0) * this.#height);
      this.#pill(w, h, BORDERS[under]);
    }
    lines.forEach((line, index) => {
      const free = w - this.width(line);
      const from = -w / 2 + free * SHARE[aside];
      const down = (index - (lines.length - 1) / 2) * this.#height;
      this.#ink(line, from, down);
    });
    this.#context.restore();
  }

  // Its middle where the canvas begins
  #plate(width: number, height: number): void {
    this.#context.fillStyle = this.#style.backgroundColor;
    this.#context.fillRect(-width / 2, -height / 2, width, height);
  }

  #pill(w: number, h: number, border: typeof BORDERS.pill): void {
    const context = this.#context;
    const [width, height] = [w + 2 * BEYOND, h - LESS * this.#height];
    context.save();
    context.beginPath();
    context.roundRect(-width / 2, -height / 2, width, height, ROUND);
    context.fillStyle = this.#style.backgroundColor;
    context.fill();
    context.globalAlpha = border.alpha;
    context.lineWidth = border.width;
    context.strokeStyle = this.#style.color;
    context.stroke();
    context.restore();
  }

  #ink(text: string, x: number, y: number): void {
    const context = this.#context;
    context.fillStyle = this.#style.color;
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
    context.font = this.#slantedFont;
    lines.forEach((line, index) => {
      const down = (index - (lines.length - 1) / 2) * this.#height;
      this.#ink(line, -this.slantedWidth(line) / 2, down);
    });
    context.lineWidth = BORDERS.pill.width;
    context.strokeStyle = this.#style.color;
    // The letters' outline has round corners, this border has none
    context.lineJoin = "miter";
    context.strokeRect(-width / 2, -height / 2, width, height);
    context.restore();
  }
}

/** Measures the names of a graph for its layout */
export function layoutPen(element: HTMLElement): Pen {
  const pen = new Pen(document.createElement("canvas"), element);
  pen.ahead();
  return pen;
}
