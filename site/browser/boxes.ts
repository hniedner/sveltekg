// What the specs about boxes read: where a box of a colour is, and what is written on the drawing's canvases, where.
import { expect, type Locator, type Page } from "@playwright/test";
import { like, picture, type Rgb, type Spot } from "./page.ts";

export const FILL = {
  red: [208, 0, 0],
  blue: [0, 0, 208],
  green: [0, 160, 0],
  violet: [208, 0, 208],
  teal: [0, 160, 160],
  yellow: [240, 224, 64],
} satisfies Record<string, Rgb>;
export type Name = keyof typeof FILL;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The smallest rectangle around the pixels of a colour; none of zero sides */
export async function rectOf(drawing: Locator, colour: Rgb): Promise<Rect> {
  const found = (await picture(drawing)).find(like(colour));
  const { count, left, top, width, height } = found;
  return count > 0
    ? { left, top, width, height }
    : { left: 0, top: 0, width: 0, height: 0 };
}

export const middleOf = ({ left, top, width, height }: Rect): Spot => ({
  x: left + width / 2,
  y: top + height / 2,
});

/** A text as it was written: where it begins and its baseline, how wide and how large it is, in pixels of the canvas */
export interface Written {
  text: string;
  x: number;
  y: number;
  width: number;
  font: number;
  fill: string;
}

/** Run in the page before it opens: keeps what is written on each canvas since it was last cleared */
function hear() {
  const canvases = new Map<CanvasRenderingContext2D, Written[]>();
  const { prototype } = CanvasRenderingContext2D;
  const clear = Reflect.get(prototype, "clearRect") as () => void;
  const fill = Reflect.get(prototype, "fillText") as () => void;
  prototype.clearRect = function (...asks) {
    canvases.delete(this);
    Reflect.apply(clear, this, asks);
  };
  prototype.fillText = function (text, x, y, ...asks) {
    const to = this.getTransform();
    const { width } = this.measureText(text);
    const before: Partial<Record<CanvasTextAlign, number>> = {
      center: width / 2,
      right: width,
    };
    const size = /([\d.]+)px/.exec(this.font);
    const all = canvases.get(this) ?? [];
    canvases.set(this, all);
    all.push({
      text,
      x: to.a * (x - (before[this.textAlign] ?? 0)) + to.e,
      y: to.d * y + to.f,
      width: to.a * width,
      font: to.a * Number(size?.[1]),
      fill: typeof this.fillStyle === "string" ? this.fillStyle : "",
    });
    Reflect.apply(fill, this, [text, x, y, ...asks]);
  };
  Object.assign(window, { written: () => [...canvases.values()].flat() });
}

export const hearTexts = (page: Page) => page.addInitScript(hear);

// The names beside nodes are written apart from what is around them, by signs that nobody sees
const ISOLATES = /[\u2068\u2069]/g;

export const written = async (page: Page) =>
  (
    await page.evaluate(() =>
      (window as unknown as { written(): Written[] }).written(),
    )
  ).map((one) => ({ ...one, text: one.text.replace(ISOLATES, "") }));

/** What is written from within this rectangle, from the top down */
export const textsIn = async (page: Page, { left, top, ...size }: Rect) =>
  (await written(page))
    .filter(
      ({ x, y }) =>
        x >= left - 1 &&
        x <= left + size.width &&
        y >= top &&
        y <= top + size.height,
    )
    .sort((a, b) => a.y - b.y);

/** The sizes that the page's layout was last told of, by id */
export async function toldSizes(page: Page) {
  const items = page.getByRole("list", { name: "Room" }).getByRole("listitem");
  await expect(items.first()).toBeAttached();
  return Object.fromEntries(
    (await items.allTextContents()).map((line) => {
      const [id, width, height] = line.trim().split(" ");
      return [id, { width: Number(width), height: Number(height) }];
    }),
  );
}
