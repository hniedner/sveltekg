// What the specs about a pane share: what is on the drawing's canvases each time it gets another size, in the frame in
// which it is shown.
import type { Page } from "@playwright/test";

interface Inked {
  readonly count: number;
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Shot {
  readonly width: number;
  readonly height: number;
  /** Whether each canvas has as many pixels as belong to this size */
  readonly isSharp: boolean;
  readonly nodes: Inked;
  readonly names: Inked;
  /** Of all canvases, as PNG in base64 */
  readonly png: string;
}

interface Watching {
  shots: Shot[];
  written: number;
}

// Run in the page. An observer that is made after the package's own hears of each size after it, in the same frame
function look() {
  const drawing = document.querySelector<HTMLElement>(".skg-drawing")!;
  const watching: Watching = { shots: [], written: 0 };
  Object.assign(window, { watching });
  // Once for each time the names are written
  const { prototype } = CanvasRenderingContext2D;
  const clear = Reflect.get(prototype, "clearRect");
  prototype.clearRect = function (this: CanvasRenderingContext2D, ...asked) {
    if (drawing.contains(this.canvas)) watching.written += 1;
    Reflect.apply(clear, this, asked);
  };
  const shoot = () => {
    const { clientWidth: width, clientHeight: height } = drawing;
    if (width * height === 0) return;
    const sides = [width, height].map((side) =>
      Math.round(side * devicePixelRatio),
    );
    const all = [...drawing.querySelectorAll("canvas")];
    const picture = document.createElement("canvas");
    [picture.width, picture.height] = sides;
    const context = picture.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, sides[0], sides[1]);
    for (const canvas of all)
      context.drawImage(canvas, 0, 0, sides[0], sides[1]);
    const { data } = context.getImageData(0, 0, sides[0], sides[1]);
    const inked = (like: (r: number, g: number, b: number) => boolean) => {
      let [count, left, top, right, bottom] = [0, Infinity, Infinity, -1, -1];
      for (let i = 0; i < data.length; i += 4) {
        if (!like(data[i], data[i + 1], data[i + 2])) continue;
        const [x, y] = [(i / 4) % sides[0], Math.floor(i / 4 / sides[0])];
        count += 1;
        [left, right] = [Math.min(left, x), Math.max(right, x)];
        [top, bottom] = [Math.min(top, y), Math.max(bottom, y)];
      }
      return { count, left, top, right, bottom };
    };
    watching.shots.push({
      width: sides[0],
      height: sides[1],
      isSharp: all.every(
        (canvas) =>
          Math.abs(canvas.width - sides[0]) <= 1 &&
          Math.abs(canvas.height - sides[1]) <= 1,
      ),
      nodes: inked((r, g, b) => r < 60 && g < 60 && b > 180),
      names: inked((r, g, b) => r > 220 && g < 160 && b < 100),
      png: picture.toDataURL().split(",")[1],
    });
  };
  new ResizeObserver(shoot).observe(drawing);
}

/** Looks at each size from now on; `taken` answers with what there was since the last time */
export async function lookAtSizes(page: Page) {
  const taken = () =>
    page.evaluate(() => {
      const { watching } = window as unknown as { watching: Watching };
      const { written } = watching;
      watching.written = 0;
      return { written, shots: watching.shots.splice(0) };
    });
  await page.evaluate(look);
  // The size there is, which it hears of first
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => setTimeout(done))),
  );
  await taken();
  return taken;
}
