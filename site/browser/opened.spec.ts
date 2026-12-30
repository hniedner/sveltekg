// A node is opened: what comes with it has its names, in the browser's own fonts.
import { expect, test } from "@playwright/test";
import { hearNames, linesOf } from "./names-written.ts";

// The drawing's width decides by how much the view is closer than the whole graph
for (const width of [800, 1000])
  for (const at of [0, 5])
    test(`in a window of ${width} pixels, all nine nodes that come with neighbour ${at} have their names`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.addInitScript(hearNames);
      await page.goto("/?case=opened");
      const drawing = page.getByRole("img", { name: /^Zoo: / });
      await expect(drawing).toHaveAttribute("aria-busy", "false");
      await page.evaluate(
        (at) =>
          (window as unknown as { openNode(at: number): void }).openNode(at),
        at,
      );
      await expect
        .poll(async () =>
          (await linesOf(page)).filter((line) =>
            /^\W?(Red|Tiny|Lazy|Loud|Swift|Shy|Bold|Grey|Wild) /.test(line),
          ),
        )
        .toHaveLength(9);
    });
