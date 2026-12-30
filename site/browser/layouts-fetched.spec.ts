// Which script files a page fetches for its layouts. A file is told by a word of its content that survives minifying,
// read from the answer, not by its name, which the bundler chooses.
import { expect, test, type Page } from "@playwright/test";
import { pixels, unlike, watch } from "./page.ts";

// Each word is in one place of the build: a setting of ForceAtlas2, a field that only the ranks of hierarchy pass on,
// one of the radial layout, and the event the drawing listens to
const WORDS = {
  force: "barnesHutTheta",
  hierarchy: "hasStood",
  radial: "placesFor",
  drawing: "webglcontextlost",
};
type Part = keyof typeof WORDS;

// Every script of the page passes here, so that what was fetched is counted before the page has it
async function scripts(page: Page) {
  const fetched: Part[] = [];
  const held = new Map<Part, Promise<void>>();
  const failing = new Set<Part>();
  await page.route(/\.js$/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const parts = (Object.keys(WORDS) as Part[]).filter((part) =>
      body.includes(WORDS[part]),
    );
    fetched.push(...parts);
    for (const part of parts) await held.get(part);
    if (parts.some((part) => failing.has(part))) await route.abort();
    else await route.fulfill({ response, body });
  });
  return {
    /** How many files with this part the page has asked for */
    count: (part: Part) => fetched.filter((one) => one === part).length,
    /** No answer with this part reaches the page until the returned function is called */
    hold(part: Part): () => void {
      let open = () => undefined as void;
      held.set(part, new Promise((done) => (open = done)));
      return () => open();
    },
    fail: (part: Part) => failing.add(part),
    mend: (part: Part) => failing.delete(part),
  };
}

const graphOf = (page: Page) => (name: string) => ({
  drawing: page.getByRole("img", { name: new RegExp(`^${name}: `) }),
  reports: page
    .getByRole("list", { name: `Layouts of the ${name.toLowerCase()} graph` })
    .getByRole("listitem"),
});

async function open(page: Page) {
  const watched = watch(page);
  const files = await scripts(page);
  await page.goto("/?case=fetched");
  const graph = graphOf(page);
  const first = graph("First");
  const choose = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  return { ...watched, files, first, graph, choose };
}

test("a page that shows radial alone fetches neither ForceAtlas2 nor the ranks of hierarchy", async ({
  page,
}) => {
  const { files, first, errors } = await open(page);
  await expect(first.reports).toHaveText(["radial"]);
  await expect
    .poll(() => ({
      radial: files.count("radial"),
      force: files.count("force"),
      hierarchy: files.count("hierarchy"),
    }))
    .toEqual({ radial: 1, force: 0, hierarchy: 0 });
  expect(errors).toEqual([]);
});

for (const [name, part] of [
  ["Force", "force"],
  ["Hierarchy", "hierarchy"],
] as const)
  test(`a change to ${part} fetches it then, and the last picture stays busy until it is there`, async ({
    page,
  }) => {
    const { files, first, choose, errors, violations } = await open(page);
    await expect(first.reports).toHaveText(["radial"]);
    await expect.poll(violations).toEqual([]);
    const before = await pixels(first.drawing);
    const arrive = files.hold(part);
    await choose(name);
    await expect(first.drawing).toHaveAttribute("aria-busy", "true");
    await expect.poll(() => files.count(part)).toBe(1);
    await expect(first.reports).toHaveText(["radial"]);
    await expect
      .poll(async () => unlike(await pixels(first.drawing), before))
      .toBe(0);
    arrive();
    await expect(first.reports).toHaveText(["radial", part]);
    await expect(first.drawing).toHaveAttribute("aria-busy", "false");
    await expect
      .poll(async () => unlike(await pixels(first.drawing), before))
      .toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

// A guard: it holds as long as one request fetches the layouts, too
test("a layout that was fetched once is fetched no more, neither by a second change nor by a second graph", async ({
  page,
}) => {
  const { files, first, graph, choose, errors, violations } = await open(page);
  await expect(first.reports).toHaveText(["radial"]);
  await choose("Force");
  await expect(first.reports).toHaveText(["radial", "force"]);
  // Here, where no screenshot has been taken, to which WebKit's policy objects
  expect(await violations()).toEqual([]);
  await choose("Radial");
  await choose("Force");
  await expect(first.reports).toHaveText([
    "radial",
    "force",
    "radial",
    "force",
  ]);
  await choose("Add a second graph");
  await expect(graph("Second").reports).toHaveText(["force"]);
  await expect.poll(() => files.count("force")).toBe(1);
  expect(errors).toEqual([]);
});

test("a layout whose file cannot be fetched leaves the picture as it is, and a later change asks again", async ({
  page,
}) => {
  const { files, first, choose } = await open(page);
  await expect(first.reports).toHaveText(["radial"]);
  const before = await pixels(first.drawing);
  files.fail("force");
  await choose("Force");
  await expect.poll(() => files.count("force")).toBeGreaterThan(0);
  await expect(first.drawing).toHaveAttribute("aria-busy", "false");
  await expect(first.reports).toHaveText(["radial"]);
  await expect
    .poll(async () => unlike(await pixels(first.drawing), before))
    .toBe(0);
  files.mend("force");
  await choose("Radial");
  await choose("Force");
  await expect(first.reports).toHaveText(["radial", "force"]);
});

test("a first picture that waits for its layout has the spotlight as one that does not, and tells no error meanwhile", async ({
  page,
  browser,
}) => {
  const spotlit = "/?case=fetched&spotlight=child";
  // In a context of its own: WebKit keeps a page's scripts for the next one
  const other = await browser.newPage();
  await other.goto(spotlit);
  const one = graphOf(other)("First");
  await expect(one.reports).toHaveText(["radial"]);
  await expect(one.drawing).toHaveAttribute("aria-busy", "false");
  const before = await pixels(one.drawing);
  await other.close();
  const first = graphOf(page)("First");
  const { errors } = watch(page);
  const files = await scripts(page);
  const arrive = files.hold("radial");
  await page.goto(spotlit, { waitUntil: "commit" });
  // The drawing is there, and has had frames to look at what it was told
  await expect(page.locator("canvas").first()).toBeAttached();
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i += 1)
      await new Promise((done) => requestAnimationFrame(done));
  });
  await expect(first.drawing).toHaveAttribute("aria-busy", "true");
  arrive();
  await expect(first.reports).toHaveText(["radial"]);
  await expect
    .poll(async () => unlike(await pixels(first.drawing), before))
    .toBe(0);
  expect(errors).toEqual([]);
});

// A guard: the first picture is to come no later than before
test("the first layout is fetched together with the drawing, not after it", async ({
  page,
}) => {
  const files = await scripts(page);
  const arrive = files.hold("drawing");
  await page.goto("/?case=fetched", { waitUntil: "commit" });
  await expect.poll(() => files.count("radial")).toBe(1);
  arrive();
  await expect(graphOf(page)("First").reports).toHaveText(["radial"]);
});
