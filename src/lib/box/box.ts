// One box as it is measured: its lines, its size, and what the drawing asks of it.
import type { Place } from "../layout/place.ts";
import type { Cover } from "../names/choice.ts";
import type { Text } from "../names/spots.ts";
import type { Bounds, BoxSeen, DrawnBox, Standpoint } from "./drawn.ts";
import type { Tools } from "./tools.ts";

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
export function inkOn(tools: Tools, fill: string): string {
  const { BLACK, WHITE, channelsOf, readOn, rgbOf, writeColor } = tools;
  const found =
    inks.get(fill) ??
    writeColor(readOn(rgbOf(channelsOf(fill)), [BLACK, WHITE]));
  inks.set(fill, found);
  return found;
}

export class Box implements DrawnBox {
  readonly w: number;
  readonly h: number;
  readonly isCut: boolean;
  readonly said: string;
  readonly #rows: readonly string[];
  readonly #tools: Tools;

  constructor(
    tools: Tools,
    { lines, isCut }: { lines: readonly string[]; isCut: boolean },
    note: string | undefined,
    width: (text: string) => number,
    line: number,
  ) {
    this.#tools = tools;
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

  write(context: CanvasRenderingContext2D, line: number, seen: BoxSeen): void {
    if (this.#isOut(context.canvas, seen)) return;
    this.#rim(context, seen);
    // `line` is 1.2 times the size of the letters
    if ((line / 1.2) * seen.share >= LEAST) this.#text(context, line, seen);
  }

  // A border that is thin on the screen: of one of its pixels at least
  #rim(
    context: CanvasRenderingContext2D,
    { x, y, share, border }: BoxSeen,
  ): void {
    const ratio = window.devicePixelRatio;
    const scale = share * ratio;
    const thick = border.width * scale;
    if (thick === 0 || thick >= THIN) return;
    const wide = Math.max(1, thick);
    const [w, h] = [this.w * scale, this.h * scale].map(Math.round);
    // From a whole pixel, or a line of one is two pale ones
    const left = Math.round(x * ratio - w / 2) + wide / 2;
    const top = Math.round(y * ratio - h / 2) + wide / 2;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.strokeStyle = border.color;
    context.lineWidth = wide;
    context.beginPath();
    context.roundRect(left, top, w - wide, h - wide, ROUND * scale);
    context.stroke();
  }

  #text(
    context: CanvasRenderingContext2D,
    line: number,
    { x, y, share, fill, ink, muted }: BoxSeen,
  ): void {
    const ratio = window.devicePixelRatio;
    const scale = share * ratio;
    context.setTransform(scale, 0, 0, scale, x * ratio, y * ratio);
    context.fillStyle = ink ?? inkOn(this.#tools, fill);
    context.globalAlpha = muted ? FADED : 1;
    context.direction = "ltr";
    this.#rows.forEach((row, i) => {
      const down = (i - (this.#rows.length - 1) / 2) * line;
      context.fillText(apart(row), ACROSS - this.w / 2, down);
    });
  }

  stand(name: string, text: Text, { at, share }: Standpoint) {
    const { offOf, spotAt, wholeOf } = this.#tools;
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

  under({ x, y }: Place, zoom: number, cover: Cover): number | undefined {
    const [half, high] = [(this.w / 2) * zoom, (this.h / 2) * zoom];
    const [wide, deep] = [cover.width / 2, cover.height / 2];
    const isUnder =
      Math.abs(x - cover.x - wide) < half + wide &&
      Math.abs(y - cover.y - deep) < high + deep;
    return isUnder ? high + cover.y + cover.height : undefined;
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

  covered(way: readonly Place[], share: number): number {
    const [middle] = way;
    const sides = { x: (this.w / 2) * share, y: (this.h / 2) * share };
    // The part of a piece of the way up to where it leaves the box at these sides
    const partOf = (from: Place, to: Place, side: "x" | "y"): number => {
      const [a, b] = [from, to].map((at) => at[side] - middle[side]);
      return Math.abs(b) > sides[side]
        ? (Math.sign(b) * sides[side] - a) / (b - a)
        : 1;
    };
    let long = 0;
    for (let i = 1; i < way.length; i += 1) {
      const [from, to] = [way[i - 1], way[i]];
      const part = Math.min(partOf(from, to, "x"), partOf(from, to, "y"));
      long += part * Math.hypot(to.x - from.x, to.y - from.y);
      if (part < 1) break;
    }
    return long;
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
