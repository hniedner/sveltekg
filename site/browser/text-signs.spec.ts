// The graph as text: what is blue goes to another entry and says which way by a sign, what has a frame chooses in the
// drawing, and a neighbour's name and its button stay together.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { withoutWebGL2 } from "./page.ts";

const DOWN = /^"↓" \/ ""$/;
const UP = /^"↑" \/ ""$/;
const NONE = /^(none|normal)$/;

// Without a drawing the text is open
async function open(page: Page, query: string) {
  await withoutWebGL2(page);
  await page.goto(`/?case=${query}`);
  const graph = page.getByRole("group", { name: /^(Signs|Text)$/ });
  await expect(graph.locator(".skg-item").first()).toBeVisible();
  return graph;
}

// The sign is made in CSS, so only the pseudo-element tells it
const behind = (button: Locator) =>
  button.evaluate((element) => getComputedStyle(element, "::after").content);

// A link is called by its node alone, with or without its sign
async function expectSign(link: Locator, name: string, sign: RegExp) {
  await expect(link).toHaveAccessibleName(name);
  await expect(link).toHaveText(name);
  await expect.poll(() => behind(link)).toMatch(sign);
}

test("a neighbour's name shows whether its entry is further down or up, also after the order has changed, and no sign to itself", async ({
  page,
}) => {
  const graph = await open(page, "text-signs");
  // By its own button's name, which no other entry's own button has
  const entry = (name: string) =>
    graph.locator(".skg-item").filter({
      has: page.locator(":scope > .skg-name", { hasText: name }),
    });
  const link = (from: string, group: string, to: string) =>
    entry(from)
      .getByRole("group", { name: group, exact: true })
      .getByRole("button", { name: to, exact: true });
  const check = async (toAsh: RegExp, toCat: RegExp) => {
    await expectSign(link("Bee", "eats:", "Ash"), "Ash", toAsh);
    await expectSign(link("Bee", "eats:", "Cat"), "Cat", toCat);
    await expectSign(link("Bee", "eats:", "Bee"), "Bee", NONE);
    await expectSign(link("Bee", "eats, from:", "Bee"), "Bee", NONE);
    // The way back is the other way
    await expectSign(link("Ash", "eats, from:", "Bee"), "Bee", toCat);
    await expectSign(link("Cat", "eats, from:", "Bee"), "Bee", toAsh);
  };
  await check(UP, DOWN);
  await page.getByRole("button", { name: "Turn the order" }).click();
  await expect(graph.locator(".skg-item > .skg-name")).toHaveText([
    "Cat",
    "Bee",
    "Ash",
  ]);
  await check(DOWN, UP);
});

test("the link to the end of the text shows that it goes down, the one to its start that it goes up", async ({
  page,
}) => {
  const graph = await open(page, "text");
  for (const [name, sign] of [
    ["To the end of the text", DOWN],
    ["To the start of the text", UP],
  ] as const) {
    const jump = graph.getByRole("button", { name, exact: true });
    await expect(jump).toBeVisible();
    await expectSign(jump, name, sign);
  }
});

const frame = (button: Locator) =>
  button.evaluate((element) => {
    const style = getComputedStyle(element);
    return [
      style.borderTopWidth,
      style.borderTopStyle,
      style.borderTopColor,
      style.borderTopLeftRadius,
    ].join(" ");
  });

for (const forcedColors of ["none", "active"] as const) {
  test(`with forced colours ${forcedColors}, the button of an edge has the frame of a node's name, pressed or not`, async ({
    page,
  }) => {
    await page.emulateMedia({ forcedColors });
    const graph = await open(page, "text-signs");
    const name = graph
      .getByRole("button", { name: "Ash", exact: true })
      .and(graph.locator(".skg-name"));
    const edge = graph.getByRole("button", { name: "Bee, eats, Ash" });
    await expect.poll(async () => await frame(edge)).toBe(await frame(name));
    // The two that are pressed: a node's name has no selection here, so it is said to be pressed by hand
    await edge.click();
    await expect(edge).toHaveAttribute("aria-pressed", "true");
    await name.evaluate((element) =>
      element.setAttribute("aria-pressed", "true"),
    );
    await page.mouse.move(0, 0);
    await expect.poll(async () => await frame(edge)).toBe(await frame(name));
    await expect(edge).toHaveCSS("border-top-width", "2px");
  });
}

// Each neighbour's name in the hub's entry with what follows it: those where that does not begin beside the last line
// of the name
const parted = (graph: Locator) =>
  graph
    .locator(".skg-item")
    .first()
    .locator(".skg-link")
    .evaluateAll((links) =>
      links.flatMap((link) => {
        // Its next element, or the one after what holds it
        const next =
          link.nextElementSibling ?? link.parentElement?.nextElementSibling;
        const name = link.getBoundingClientRect();
        const after = next?.getClientRects()[0];
        // A line is as high as a button at least
        const beside =
          after &&
          after.top < name.bottom &&
          after.bottom > name.bottom - 24 &&
          (after.left >= name.right - 1 || after.right <= name.left + 1);
        // Words, not a button, may be right under it, where a line has no room for both
        const item = link.closest("li")!;
        const { paddingLeft, paddingRight } = getComputedStyle(item);
        const room =
          item.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
        // The space after the words is part of what has to fit
        const gap = parseFloat(
          getComputedStyle(link.parentElement!).marginInlineEnd,
        );
        const under =
          after &&
          next.matches("bdi") &&
          Math.abs(after.top - name.bottom) <= 1 &&
          name.width + after.width + gap > room - 1;
        return beside || under ? [] : [link.textContent.trim()];
      }),
    );

// What reaches out of the list of the text, which scrolls down only
const outside = (graph: Locator) =>
  graph.locator(".skg-list").evaluate((pane) => {
    const { left, right } = pane.getBoundingClientRect();
    const out = [...pane.querySelectorAll("button, bdi")].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.left < left - 0.5 || box.right > right + 0.5;
    });
    return [
      ...out.map((element) => element.textContent.trim()),
      ...(pane.scrollWidth > pane.clientWidth ? ["the list scrolls"] : []),
    ];
  });

for (const [query, pairs, follows] of [
  ["text-signs-long", 26, "its button"],
  ["text-signs-chosen", 24, "the words that say the edge is chosen"],
] as const) {
  test(`at 390 pixels a neighbour's name and ${follows} do not part at a line break`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const graph = await open(page, query);
    await expect(
      graph.locator(".skg-item").first().locator(".skg-link"),
    ).toHaveCount(pairs);
    await expect.poll(() => parted(graph)).toEqual([]);
  });
}

test("at 390 pixels the words that say that an edge is chosen stand under a long name, which has the width of the line", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const graph = await open(page, "text-signs-chosen-long");
  const pair = graph
    .locator(".skg-item")
    .first()
    .locator(".skg-pair", { hasText: "a long name of many words" });
  const [name, words] = [pair.locator(".skg-link"), pair.locator("bdi")];
  await expect
    .poll(async () => {
      const [over, under] = [
        (await name.boundingBox())!,
        (await words.boundingBox())!,
      ];
      return under.y >= over.y + over.height - 1 && over.width > 200;
    })
    .toBe(true);
  await expect.poll(() => outside(graph)).toEqual([]);
});

test("at 390 pixels long names break within themselves, nothing runs out of the pane and every button is 24 pixels high", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const graph = await open(page, "text-signs-long");
  const long = graph
    .locator(".skg-item")
    .first()
    .getByRole("button", { name: /^onelongword/ })
    .and(graph.locator(".skg-link"));
  await expect
    .poll(async () => (await long.boundingBox())!.height)
    .toBeGreaterThan(40);
  await expect.poll(() => outside(graph)).toEqual([]);
  await expect
    .poll(() =>
      graph.getByRole("button").evaluateAll((buttons) =>
        buttons
          // Firefox has it a hundred-thousandth less
          .filter((one) => one.getBoundingClientRect().height < 23.99)
          .map((one) => one.textContent.trim()),
      ),
    )
    .toEqual([]);
});
