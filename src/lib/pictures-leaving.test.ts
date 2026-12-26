// A picture that is asked for as the graph goes: every request ends, with a picture or with an Error that says why.
// With a drawing: site/browser/png.spec.ts
import { render } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, expect, test, vi } from "vitest";
import { drawings, nodes, type Methods } from "../../test/drawn-graph.ts";
import LeavingHost from "../../test/LeavingHost.svelte";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const GONE =
  "The graph is no longer on the page, so there is no picture of it.";

interface Host {
  graph(): Methods;
  other(): Methods;
  leave(): void;
  change(): void;
  asked(): Promise<Blob>[];
}

// What a request has come to; one that has not ended a second later never does: nothing is left that could end it
function answer(picture: Promise<Blob>): Promise<string> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    picture.then(
      () => "a picture",
      (error: unknown) =>
        error instanceof Error ? error.message : `no Error: ${String(error)}`,
    ),
    new Promise<string>((done) => {
      timer = setTimeout(() => done("never settled"), 1000);
    }),
  ]).finally(() => clearTimeout(timer));
}
const answers = (...pictures: Promise<Blob>[]) =>
  Promise.all(pictures.map(answer));

interface Props {
  way?: "if" | "each" | "key" | "page";
  from?: "effect.pre" | "effect" | "cleanup";
  hidden?: boolean;
  asks?: (view: Methods) => void;
}

// Its drawing still on the way
async function loading(props: Props = {}) {
  const stage = await drawings();
  const view = render(LeavingHost, { nodes, ...props });
  flushSync();
  return { ...stage, host: view.component as unknown as Host };
}
// Drawn and at rest
async function drawn(props: Props = {}) {
  const it = await loading(props);
  await it.loaded(props.way === "each" ? 2 : 1);
  return it;
}

test.each<[string, Props]>([
  ["an {#if}", { way: "if" }],
  ["an {#each}, as its item leaves the list,", { way: "each" }],
  ["a {#key} block", { way: "key" }],
  ["the change of the page that holds it", { way: "page" }],
])(
  "a picture asked for in the step in which %s takes the graph away is refused, with the reason",
  async (_, props) => {
    const { host } = await drawn(props);
    const picture = host.graph().toPng();
    host.leave();
    expect(await answer(picture)).toBe(GONE);
  },
);

test("of a list the graph that stays gives its picture, asked for in the step in which the other leaves", async () => {
  const { host } = await drawn({ way: "each" });
  const picture = host.other().toPng();
  host.leave();
  expect(await answer(picture)).toBe("a picture");
});

test("the graph that a {#key} block puts in the place of the old one gives its picture", async () => {
  const { host } = await drawn({ way: "key" });
  const old = host.graph();
  const before = old.toPng();
  host.leave();
  await tick();
  expect(host.graph()).not.toBe(old);
  const after = host.graph().toPng();
  expect(await answers(before, after)).toEqual([GONE, "a picture"]);
});

test("two requests that wait in the step in which the graph goes both end", async () => {
  const { host } = await drawn();
  const graph = host.graph();
  const pictures = [graph.toPng(), graph.toPng()];
  host.leave();
  expect(await answers(...pictures)).toEqual([GONE, GONE]);
});

test("a graph that goes in the same step before its drawing is loaded refuses the picture", async () => {
  const { host, made } = await loading();
  expect(made()).toBe(0);
  const picture = host.graph().toPng();
  host.leave();
  expect(await answer(picture)).toBe(GONE);
});

test("a graph hidden by CSS that goes in the same step refuses the picture", async () => {
  const { host, resize } = await drawn({ hidden: true });
  resize(0, 0);
  const picture = host.graph().toPng();
  host.leave();
  expect(await answer(picture)).toBe(GONE);
});

test.each<[string, NonNullable<Props["from"]>]>([
  ["before the page changes", "effect.pre"],
  ["after the page has changed", "effect"],
  ["from the cleanup of the effect", "cleanup"],
])(
  "a picture asked for by an effect of the application, %s, in the step in which the graph goes is refused",
  async (_, from) => {
    const { host } = await drawn({ from });
    host.leave();
    await tick();
    expect(host.asked()).toHaveLength(1);
    expect(await answers(...host.asked())).toEqual([GONE]);
  },
);

test("a request that waits and one from the cleanup of an effect, in the step in which the graph goes, both end", async () => {
  const { host } = await drawn({ from: "cleanup" });
  const picture = host.graph().toPng();
  host.leave();
  await tick();
  expect(host.asked()).toHaveLength(1);
  expect(await answers(picture, ...host.asked())).toEqual([GONE, GONE]);
});

test("of a graph that stays, a request and one from the cleanup of an effect in the same step both get their picture", async () => {
  const { host } = await drawn({ from: "cleanup" });
  const picture = host.graph().toPng();
  host.change();
  await tick();
  expect(host.asked()).toHaveLength(1);
  expect(await answers(picture, ...host.asked())).toEqual([
    "a picture",
    "a picture",
  ]);
});

test("of a graph that stays, a move of the view and one from the cleanup of an effect in the same step are both made", async () => {
  const { host, since } = await drawn({
    from: "cleanup",
    asks: (view) => view.zoomIn(),
  });
  since();
  host.graph().flyTo("a");
  host.change();
  await tick();
  expect(since()).toEqual(["glide to a", "zoom 1"]);
});

test("a graph that has gone refuses a picture that is asked for later", async () => {
  const { host } = await drawn();
  const graph = host.graph();
  host.leave();
  await tick();
  expect(await answer(graph.toPng())).toBe(GONE);
});
