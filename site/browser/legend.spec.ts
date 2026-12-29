// The legend with the graph it is for. Each type of the page has a shape and a colour of its own, by which the pixels
// of the drawing and of a legend entry's sample are read.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  atRest,
  contrast,
  inked,
  like,
  picture,
  watch,
  type Rgb,
} from "./page.ts";

const NODES = {
  Organ: [208, 0, 0],
  Region: [0, 0, 208],
  // The vessels' own colour cannot be read: this is the one for all
  Vessel: [0, 160, 0],
  Cell: [208, 0, 208],
  Tissue: [0, 150, 200],
  Space: [128, 80, 0],
} satisfies Record<string, Rgb>;
const EDGES = {
  "is a": [230, 120, 0],
  "part of": [120, 0, 208],
} satisfies Record<string, Rgb>;
// Around the organs
const RIM: Rgb = [255, 208, 0];
const NAMES = [...Object.keys(NODES), ...Object.keys(EDGES)];

// At least half covered by one of these colours, over white: a mix of it and white, and of no other colour
const covered =
  (...colours: Rgb[]) =>
  (pixel: Rgb): boolean =>
    colours.some((colour) => {
      const way = colour.map((value) => value - 255);
      const from = pixel.map((value) => value - 255);
      const share =
        way.reduce((sum, value, i) => sum + value * from[i], 0) /
        way.reduce((sum, value) => sum + value * value, 0);
      const aside = Math.hypot(
        ...from.map((value, i) => value - share * way[i]),
      );
      return share >= 0.5 && share <= 1.15 && aside < 40;
    });

async function open(page: Page) {
  const { errors, violations } = watch(page);
  await page.goto("/?case=legend");
  const legend = page.getByRole("group", { name: "Legend", exact: true });
  const drawing = page.getByRole("img", { name: /^Types: / });
  await expect(legend.getByRole("button")).toHaveCount(NAMES.length);
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  // Read before the first screenshot, which in WebKit raises a violation of its own
  await expect.poll(violations).toEqual([]);
  const entry = (name: string) =>
    legend.getByRole("button", { name, exact: true });
  // By its element: the sample has no role or name, being hidden from assistive technology
  const sample = (name: string) => entry(name).locator("svg");
  return { legend, drawing, entry, sample, errors };
}

// The box of each colour in the drawing, of its solid pixels only: where two colours meet, a mix of them can pass for
// a third
async function drawn(drawing: Locator) {
  const shown = await picture(drawing);
  return Object.fromEntries(
    Object.entries({ ...NODES, ...EDGES }).map(([name, colour]) => {
      const { count, ...box } = shown.find(like(colour));
      // A few stray pixels of antialiasing are not a node or an edge
      return [name, count > 20 ? box : "not drawn"];
    }),
  );
}

async function home(drawing: Locator) {
  await expect
    .poll(async () => Object.values(await drawn(drawing)))
    .not.toContain("not drawn");
  return atRest(drawing.page(), () => drawn(drawing));
}
const without = (
  all: Awaited<ReturnType<typeof drawn>>,
  ...names: string[]
) => ({
  ...all,
  ...Object.fromEntries(names.map((name) => [name, "not drawn"])),
});

test("a toggle hides the type's nodes, with their edges, and brings them back where they were", async ({
  page,
}) => {
  const { drawing, entry, errors } = await open(page);
  const before = await home(drawing);

  // The vessel's one edge is the only one of its type
  await entry("Vessel").click();
  await expect(entry("Vessel")).toHaveAttribute("aria-pressed", "false");
  await expect
    .poll(async () => {
      const now = await drawn(drawing);
      // The other type of edge loses nothing, but a part of it may have lain under the vessel's
      return { ...now, "part of": now["part of"] === "not drawn" };
    })
    .toEqual({ ...without(before, "Vessel", "is a"), "part of": false });
  await entry("Vessel").click();
  await expect(entry("Vessel")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => drawn(drawing)).toEqual(before);
  expect(errors).toEqual([]);
});

test("a toggle hides the type's edges and no node, and brings them back where they were", async ({
  page,
}) => {
  const { drawing, entry, errors } = await open(page);
  const before = await home(drawing);
  await entry("part of").click();
  await expect
    .poll(async () => {
      const now = await drawn(drawing);
      return { ...now, "is a": now["is a"] === "not drawn" };
    })
    .toEqual({ ...without(before, "part of"), "is a": false });
  await entry("part of").click();
  await expect.poll(() => drawn(drawing)).toEqual(before);
  expect(errors).toEqual([]);
});

// What of a shape can be told at any size: how much of its box it fills, the box's width to its height, which of the
// box's corners it reaches, and whether two points further in on its left side are in it
async function form(element: Locator, ...colours: Rgb[]) {
  const shown = await picture(element, 0);
  const passes = covered(...colours);
  const box = shown.find(passes);
  if (box.count <= 20) return undefined;
  const at = (x: number, y: number) =>
    passes(
      shown.at(box.left + x * (box.width - 1), box.top + y * (box.height - 1)),
    );
  return {
    filled: box.count / (box.width * box.height),
    aspect: box.width / box.height,
    reaches: [
      at(0.12, 0.1),
      at(0.88, 0.1),
      at(0.12, 0.9),
      at(0.88, 0.9),
      at(0.19, 0.19),
      at(0.19, 0.81),
    ],
  };
}

// Four times as large, as a reader's zoom makes it: at its own size a part of a pixel, by which the text before it ends
// elsewhere in each browser, would decide what is in the shape
const enlarge = (sample: Locator) =>
  sample.evaluate(({ style }: SVGElement) => {
    style.width = "96px";
    style.height = "96px";
  });

for (const [name, colour] of Object.entries(NODES)) {
  test(`the sample of ${name} has the colour and shape its node is drawn in`, async ({
    page,
  }) => {
    const { drawing, entry, sample } = await open(page);
    await enlarge(sample(name));
    // Without the edges, which end at the nodes and mix their colours into their outlines
    for (const edge of Object.keys(EDGES)) await entry(edge).click();
    await expect
      .poll(async () => {
        const now = await drawn(drawing);
        return Object.keys(EDGES).map((edge) => now[edge]);
      })
      .toEqual(["not drawn", "not drawn"]);
    // Where border and fill meet, a pixel may hold any mix of the two
    const colours: Rgb[] =
      name === "Organ"
        ? [0, 1, 2, 3, 4, 5, 6, 7, 8]
            .map((eighth) => eighth / 8)
            .map(
              (share) =>
                colour.map(
                  (value, i) => value + share * (RIM[i] - value),
                ) as unknown as Rgb,
            )
        : [colour];
    const node = await atRest(page, () => form(drawing, ...colours));
    expect(node).toBeDefined();
    await expect
      .poll(async () => {
        const shown = await form(sample(name), ...colours);
        const wanted = node!;
        if (!shown) return "no such colour";
        return {
          filled: Math.abs(shown.filled - wanted.filled) < 0.12,
          aspect: Math.abs(shown.aspect - wanted.aspect) < 0.25,
          reaches: String(shown.reaches) === String(wanted.reaches),
        };
      })
      .toEqual({ filled: true, aspect: true, reaches: true });
  });
}

test("the sample of a node with a border has it around its colour", async ({
  page,
}) => {
  const { sample } = await open(page);
  await enlarge(sample("Organ"));
  await expect
    .poll(async () => {
      const shown = await picture(sample("Organ"), 0);
      const { left, top, width, height } = shown.find(
        covered(NODES.Organ, RIM),
      );
      const middle = top + height / 2;
      return {
        rim: covered(RIM)(shown.at(left + 4, middle)),
        inside: covered(NODES.Organ)(shown.at(left + width / 2, middle)),
      };
    })
    .toEqual({ rim: true, inside: true });
});

for (const [name, width] of [
  ["is a", 8],
  ["part of", 3],
] as const) {
  test(`the sample of ${name} has its edge's colour and width, with an arrow head`, async ({
    page,
  }) => {
    const { sample } = await open(page);
    await expect
      .poll(async () => {
        const shown = await picture(sample(name), 0);
        const passes = covered(EDGES[name]);
        const box = shown.find(passes);
        // How thick the colour is in each of its columns, from thin to thick
        const thick = Array.from({ length: Math.max(box.width, 0) }, (_, x) => {
          let count = 0;
          for (let y = box.top; y < box.top + box.height; y += 1)
            if (passes(shown.at(box.left + x, y))) count += 1;
          return count;
        }).sort((a, b) => a - b);
        const line = thick[Math.floor(thick.length / 2)] ?? 0;
        return {
          line: Math.abs(line - width) <= 1.5,
          head: (thick.at(-1) ?? 0) >= line + 3,
          long: box.width > box.height,
        };
      })
      .toEqual({ line: true, head: true, long: true });
  });
}

// The colour of the sample beside its diamond, in the corner of the diamond's box. The diamond is found by its own
// colour, whatever the surface is
async function ground(sample: Locator) {
  const shown = await picture(sample, 0);
  const { left, top, count } = shown.find(like(NODES.Region));
  return count > 0 ? String(shown.at(left + 1, top + 1)) : "no diamond";
}

// The drawing's surface, where nothing is drawn
const surface = async (drawing: Locator) =>
  String((await picture(drawing, 0)).at(4, 4));

test("a sample stands on the drawing's surface, dark in a dark scheme, and the entries take the package's tokens", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  const { drawing, entry, sample } = await open(page);
  // Against white, as text would have to
  await expect
    .poll(async () => {
      const colour = (await surface(drawing)).split(",").map(Number);
      return contrast(colour as unknown as Rgb, [255, 255, 255]);
    })
    .toBeGreaterThan(4.5);
  await expect
    .poll(
      async () => (await ground(sample("Region"))) === (await surface(drawing)),
    )
    .toBe(true);
  await page.evaluate(() => {
    const { style } = document.documentElement;
    style.setProperty("--skg-drawing", "rgb(250, 250, 200)");
    style.setProperty("--skg-surface", "rgb(17, 24, 39)");
    style.setProperty("--skg-text", "rgb(243, 244, 246)");
  });
  await expect.poll(() => ground(sample("Region"))).toBe("250,250,200");
  await expect(entry("Region")).toHaveCSS("color", "rgb(243, 244, 246)");
  await expect(entry("Region")).toHaveCSS(
    "background-color",
    "rgb(17, 24, 39)",
  );
});

test("each entry is at least 24 px high and wide", async ({ page }) => {
  const { legend } = await open(page);
  await expect
    .poll(async () => {
      const boxes = await Promise.all(
        (await legend.getByRole("button").all()).map(
          async (it) => (await it.boundingBox())!,
        ),
      );
      return boxes.filter(({ width, height }) => width < 24 || height < 24);
    })
    .toEqual([]);
});

test("the keyboard goes through the entries with Tab and toggles with Enter and Space, with a focus that shows", async ({
  page,
  browserName,
}) => {
  const { entry, errors } = await open(page);
  // WebKit, as Safari, takes Tab to every control only with Alt
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const look = async (name: string) => {
    const { x, y, width, height } = (await entry(name).boundingBox())!;
    const clip = { x: x - 4, y: y - 4, width: width + 8, height: height + 8 };
    return (await page.screenshot({ clip })).toString("base64");
  };
  const unfocused = await look("Region");
  await entry("Organ").focus();
  await page.keyboard.press(tab);
  await expect(entry("Region")).toBeFocused();
  await expect.poll(() => look("Region")).not.toBe(unfocused);
  await page.keyboard.press("Enter");
  await expect(entry("Region")).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Space");
  await expect(entry("Region")).toHaveAttribute("aria-pressed", "true");
  await expect(entry("Region")).toBeFocused();
  expect(errors).toEqual([]);
});

// How far each pixel of an element is from its ground, whatever the colour of either
async function marks(element: Locator) {
  const { width, height, at } = await picture(element);
  const seen = new Map<string, number>();
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1)
      seen.set(String(at(x, y)), (seen.get(String(at(x, y))) ?? 0) + 1);
  const [under] = [...seen].sort((a, b) => b[1] - a[1])[0];
  const ground = under.split(",").map(Number);
  const strength = (x: number, y: number) =>
    Math.max(...at(x, y).map((value, i) => Math.abs(value - ground[i])));
  return { width, height, strength };
}

type Marks = Awaited<ReturnType<typeof marks>>;

// The pixels with a clear mark in one and nothing in the other: a change of colour, dimming too, leaves marks where
// they were
function moved(one: Marks, other: Marks) {
  let count = 0;
  for (let y = 4; y < one.height - 4; y += 1)
    for (let x = 4; x < one.width - 4; x += 1)
      if (one.strength(x, y) > 100 && other.strength(x, y) < 30) count += 1;
  return count;
}

for (const forcedColors of ["none", "active"] as const) {
  for (const name of ["Organ", "is a"]) {
    test(`with forced colours ${forcedColors}, the hidden entry ${name} is told by more than its colour`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors });
      const { entry } = await open(page);
      const shown = await marks(entry(name));
      await entry(name).click();
      await expect(entry(name)).toHaveAttribute("aria-pressed", "false");
      // Neither under the pointer nor in focus, as before the click
      await entry(name).blur();
      await page.mouse.move(0, 0);
      await expect
        .poll(async () => {
          const hidden = await marks(entry(name));
          const resized =
            hidden.width !== shown.width || hidden.height !== shown.height;
          return resized || moved(shown, hidden) + moved(hidden, shown) > 5;
        })
        .toBe(true);
    });
  }
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`in the ${colorScheme} colour scheme axe finds no violation, with a type hidden`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { entry } = await open(page);
    await entry("Organ").click();
    await expect(entry("Organ")).toHaveAttribute("aria-pressed", "false");
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test(`with forced colours in the ${colorScheme} scheme, each entry's text and sample show`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme, forcedColors: "active" });
    const { drawing, entry, sample } = await open(page);
    await expect
      .poll(async () =>
        Promise.all(
          NAMES.map(async (name) => {
            const colour = { ...NODES, ...EDGES }[name as keyof typeof NODES];
            const shown = await picture(sample(name), 0);
            return {
              name,
              entry: (await inked(entry(name))).standingOut > 12,
              sample: shown.find(covered(colour)).count > 20,
            };
          }),
        ),
      )
      .toEqual(NAMES.map((name) => ({ name, entry: true, sample: true })));
    // Which of the two surfaces a dark scheme has in forced colours differs between engines
    await expect
      .poll(
        async () =>
          (await ground(sample("Region"))) === (await surface(drawing)),
      )
      .toBe(true);
  });
}

test("with forced colours on a light page, a sample stands on white", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light", forcedColors: "active" });
  const { sample } = await open(page);
  await expect.poll(() => ground(sample("Region"))).toBe("255,255,255");
});

test("a long type name breaks and does not widen a narrow page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/?case=legend-pale");
  await expect(page.getByText(/^https:/)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(320);
});

test("with colours that let the ground through, a sample is mixed as its node is drawn", async ({
  page,
}) => {
  await page.goto("/?case=legend-pale");
  const legend = page.getByRole("group", { name: "Legend", exact: true });
  const drawing = page.getByRole("img", { name: /^Types: / });
  await expect(drawing).toHaveAttribute("aria-busy", "false");
  // The middle of the one shape in a picture, and its rim on the left
  const mix = async (element: Locator, edge?: number) => {
    const shown = await picture(element, edge);
    const { left, top, width, height, count } = shown.find(
      (colour) => Math.min(...colour) < 235,
    );
    if (count < 20) return undefined;
    const middle = top + height / 2;
    return {
      fill: shown.at(left + width / 2, middle),
      rim: shown.at(left + width * 0.08, middle),
    };
  };
  for (const [index, name] of ["Pale fill", "Pale rim"].entries()) {
    await page
      .getByRole("button", { name: "Show", exact: true })
      .nth(index)
      .click();
    const sample = legend.getByRole("listitem").nth(index).locator("svg");
    await expect(legend.getByText(name)).toBeVisible();
    await expect
      .poll(async () => {
        const [node, shown] = [await mix(drawing), await mix(sample, 0)];
        if (!node || !shown) return "not drawn";
        return {
          fill: like(node.fill)(shown.fill),
          rim: like(node.rim)(shown.rim),
        };
      })
      .toEqual({ fill: true, rim: true });
  }
});

test("the sample of an edge without a width has a line, as in the drawing", async ({
  page,
}) => {
  await page.goto("/?case=legend-pale");
  const sample = page
    .getByRole("list", { name: "Edges" })
    .getByRole("listitem")
    .locator("svg");
  await expect
    .poll(async () => {
      const shown = await picture(sample, 0);
      return shown.find((colour) => Math.min(...colour) < 200).width;
    })
    .toBeGreaterThan(30);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`the lists of rules are read in the ${colorScheme} colour scheme, the larger node of a scale has the larger sample, and axe finds no violation`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const { errors } = watch(page);
    await page.goto("/?case=legend-rules");
    const legend = page.getByRole("group", { name: "Legend" });
    const listed = async (name: string) =>
      legend
        .getByRole("list", { name, exact: true })
        .getByRole("listitem")
        .allInnerTexts();
    expect(await listed("count")).toEqual(["from 0 to 500"]);
    expect(await listed("Status")).toEqual(["draft", "final"]);
    expect(await listed("Evidence")).toEqual(["weak"]);
    const sizes = await legend
      .getByRole("list", { name: "count" })
      .locator(".skg-sample path")
      .evaluateAll((all) => all.map((it) => it.getBoundingClientRect().width));
    expect(sizes[1] / sizes[0]).toBeCloseTo(20 / 6, 1);
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    expect(errors).toEqual([]);
  });
