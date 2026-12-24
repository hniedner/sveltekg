import type { Place } from "./layout/place.ts";
import { shorten } from "./label-text.js";
import type { Spot } from "./names/spots.ts";

// Of a line of text, in heights of its font
const LINE = 1.2;
// Of the outline, half of which lies outside of the letters, and how far a plate reaches beyond its text, in pixels
const OUTLINE = 3;
const BEYOND = 3;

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
  const known = new Map<string, Answer>();
  return {
    of(this: void, text: string): Answer {
      const answer = known.get(text) ?? ask(text);
      known.set(text, answer);
      return answer;
    },
    forget: () => known.clear(),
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

/** Writes on a canvas that covers `element`, in the font and the colours that the stylesheets give the element */
export class Pen {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  /** It follows the element */
  readonly #style: CSSStyleDeclaration;
  readonly #measure = (text: string) =>
    this.#context.measureText(apart(text)).width;
  readonly #widths = remembered(this.#measure);
  #font = "";
  #height = 0;

  constructor(canvas: HTMLCanvasElement, element: HTMLElement) {
    this.#canvas = canvas;
    this.#context = canvas.getContext("2d")!;
    this.#style = getComputedStyle(element);
  }

  /** Of a text, in pixels */
  readonly width = (text: string): number => this.#widths.of(text);

  /** Of a line, in pixels */
  get height(): number {
    return this.#height;
  }

  /** As much of a text as fits into a width. What is tried on the way there is not remembered */
  readonly cut = (text: string, most: number): string =>
    shorten(text, this.#measure, most);

  /** The texts are to be measured anew */
  forget(): void {
    this.#widths.forget();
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
    this.#height = LINE * parseFloat(fontSize);
    this.forget();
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
    ground: boolean,
    /** Of the size of its letters */
    share = 1,
  ): void {
    this.#context.save();
    this.#context.translate(at.x, at.y);
    this.#context.scale(share, share);
    if (ground) this.#plate(-w / 2, -h / 2, w, h);
    lines.forEach((line, index) => {
      const free = w - this.width(line);
      const from = -w / 2 + free * SHARE[side.split(" ")[0]];
      const down = (index - (lines.length - 1) / 2) * this.#height;
      this.#ink(line, from, down);
    });
    this.#context.restore();
  }

  #plate(x: number, y: number, width: number, height: number): void {
    this.#context.fillStyle = this.#style.backgroundColor;
    this.#context.fillRect(x - BEYOND, y, width + 2 * BEYOND, height);
  }

  #ink(text: string, x: number, y: number): void {
    const context = this.#context;
    context.fillStyle = this.#style.color;
    context.strokeText(apart(text), x, y);
    context.fillText(apart(text), x, y);
  }

  /** From `x` on and with its middle at `y`. On a plate it covers what is under it */
  write(text: string, { x, y }: Place, plate: boolean): void {
    const height = this.#height;
    if (plate) this.#plate(x, y - height / 2, this.width(text), height);
    this.#ink(text, x, y);
  }
}
