// The drawing in the size of its element.
import type { dressed } from "./dress.ts";
import type { labels } from "./labels.ts";
import { hearRatio, hearSizes } from "./sizing.js";
import type { view } from "./view.ts";

interface Library {
  readonly resize: (force: boolean) => unknown;
  readonly refresh: () => unknown;
}

// Sigma itself follows only the window. The sample tells of another font, for which there is no event. Another size empties
// sigma's canvases and stretches the one of the labels, so all is drawn at once, before the browser shows that; first the
// edges have the width for this size. Room for labels takes longer than a frame in a large graph, and a window has another
// size in each
export const followSize = (
  sigma: Library,
  { resized }: Pick<ReturnType<typeof view>, "resized">,
  { sight }: Pick<ReturnType<typeof dressed>, "sight">,
  element: HTMLElement,
  { sample, rest }: Pick<ReturnType<typeof labels>, "sample" | "rest">,
) => {
  const each = () => {
    // By itself it leaves the canvases as they are where only the pixels of the screen have changed (4.1.2)
    sigma.resize(true);
    sight();
    sigma.refresh();
  };
  const calm = () => {
    resized();
    rest();
  };
  const ends = [hearSizes([element, sample], { each, calm }), hearRatio(each)];
  return () => ends.forEach((end) => end());
};
