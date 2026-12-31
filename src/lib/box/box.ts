// One box as it is measured: its lines, its size, and what the drawing asks of it.
import { BLACK, channelsOf, readOn, WHITE, written } from "../colours.js";
import { rgbOf } from "../ground.js";
import type { Place } from "../layout/place.ts";
import { offOf, spotAt, wholeOf, type Text } from "../names/spots.js";
import type { Bounds, BoxSeen, DrawnBox, Standpoint } from "./drawn.ts";

// Between the text and the sides of a box, and above and below it, in pixels at 1:1
export const ACROSS = 14;
export const UP = 9;
// The corners, in pixels at 1:1
export const ROUND = 6;
// The drawing library leaves out a border of fewer pixels of the screen
const THIN = 2;
/** Letters that are smaller on the screen are left out, in pixels */
const LEAST = 5;
// Of the letters of a muted box
const FADED = 0.4;
// What stays free between a box and the name of a dot, in pixels
const FREE = 2;
// Text of these scripts is written from the right
const RIGHT_TO_LEFT =
  /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;

// Apart from what is around it, a text has the direction of its own letters. Only where that is another one: whoever
// reads what is written finds the name as it is
const apart = (text: string) =>
  RIGHT_TO_LEFT.test(text) ? `\u2068${text}\u2069` : text;

const inks = new Map<string, string>();
/** Black or white, whichever stands out more on a fill that covers */
export function inkOn(fill: string): string {
  const found =
    inks.get(fill) ?? written(readOn(rgbOf(channelsOf(fill)), [BLACK, WHITE]));
  inks.set(fill, found);
  return found;
}

export class Box implements DrawnBox {
  readonly w: number;
  readonly h: number;
  readonly isCut: boolean;
  readonly said: string;
  readonly #rows: readonly string[];

  constructor(
    { lines, isCut }: { lines: readonly string[]; isCut: boolean },
    note: string | undefined,
    width: (text: string) => number,
    line: number,
  ) {
    this.#rows = note === undefined ? lines : [...lines, note];
    this.w = Math.ceil(Math.max(0, ...this.#rows.map(width))) + 2 * ACROSS;
    this.h = Math.ceil(this.#rows.length * line) + 2 * UP;
    this.isCut = isCut;
    this.said = JSON.stringify([this.w, this.h, this.#rows]);
  }

  #isOut(
    { width, height }: HTMLCanvasElement,
    { x, y, share }: Pick<BoxSeen, "x" | "y" | "share">,
  ): boolean {
    const ratio = window.devicePixelRatio;
    const [half, high] = [(this.w * share) / 2, (this.h * share) / 2];
    return (
      Math.min(x + half, width / ratio - x + half) < 0 ||
      Math.min(y + high, height / ratio - y + high) < 0
    );
  }

  write(
    context: CanvasRenderingContext2D,
    line: number,
    { x, y, share, fill, ink, muted, border }: BoxSeen,
  ): void {
    const ratio = window.devicePixelRatio;
    if (this.#isOut(context.canvas, { x, y, share })) return;
    const scale = share * ratio;
    if (border.width > 0 && border.width * scale < THIN)
      this.#rim(context, border.color, [x * ratio, y * ratio, scale]);
    // `line` is 1.2 times the size of the letters
    if ((line / 1.2) * share < LEAST) return;
    context.setTransform(scale, 0, 0, scale, x * ratio, y * ratio);
    context.fillStyle = ink ?? inkOn(fill);
    context.globalAlpha = muted ? FADED : 1;
    context.direction = "ltr";
    this.#rows.forEach((row, i) => {
      const down = (i - (this.#rows.length - 1) / 2) * line;
      context.fillText(apart(row), ACROSS - this.w / 2, down);
    });
  }

  // A border of one pixel of the screen, on whole pixels
  #rim(
    context: CanvasRenderingContext2D,
    color: string,
    [x, y, scale]: readonly [number, number, number],
  ): void {
    const [w, h] = [this.w * scale, this.h * scale].map(Math.round);
    const [left, top] = [x - w / 2, y - h / 2].map(Math.round);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.strokeStyle = color;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(left + 0.5, top + 0.5, w - 1, h - 1, ROUND * scale);
    context.stroke();
  }

  stand(name: string, text: Text, { at, share }: Standpoint) {
    const block = wholeOf(name, text);
    const half = (this.h / 2) * share;
    const [over, under] = (["above", "below"] as const).map((side) => {
      const spot = spotAt(side, block, half);
      const { dx, dy } = offOf(spot, 1);
      return { spot, x: at.x + dx, y: at.y - dy };
    });
    const found = over.y - block.h / 2 >= 0 ? over : under;
    return found;
  }

  widen({ x, y }: Bounds, at: Place): Bounds {
    const wider = (
      [low, high]: [number, number],
      middle: number,
      side: number,
    ): [number, number] => [
      Math.min(low, middle - side / 2),
      Math.max(high, middle + side / 2),
    ];
    return { x: wider(x, at.x, this.w), y: wider(y, at.y, this.h) };
  }

  reach(across: number, down: number): number {
    const long = Math.hypot(across, down) || 1;
    return Math.min(
      (this.w / 2) * (long / Math.max(1e-6, Math.abs(across))),
      (this.h / 2) * (long / Math.max(1e-6, Math.abs(down))),
    );
  }

  discs(x: number, y: number) {
    const [long, short] = [Math.max(this.w, this.h), Math.min(this.w, this.h)];
    const count = Math.ceil(long / short);
    const [each, r] = [long / count, Math.hypot(long / count, short) / 2];
    const isWide = this.w >= this.h;
    return Array.from({ length: count }, (_, i) => {
      const at = (i - (count - 1) / 2) * each;
      const [ox, oy] = isWide ? [at, 0] : [0, at];
      return { x, y, ox, oy, r, free: FREE };
    });
  }
}
