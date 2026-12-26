// What has the focus, or is the only match, belongs to an id: where that id goes, nothing else gets its place under Enter
// or Space. With real keys: site/browser/changed-lists.spec.ts
import { fireEvent, render, waitFor } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { expect, test, vi } from "vitest";
import { ownButton } from "../../test/text-buttons.ts";
import {
  GraphSearch,
  GraphView,
  type GraphNode,
  type GraphViewProps,
} from "./index.ts";

const NODES = ["Heart", "Organ", "Chest"].map((label, i) => ({
  id: "abc"[i],
  label,
}));
const [heart, organ, chest] = NODES;
// Every node has a link in its entry, and one that leads to it
const RING = [
  { source: "a", target: "b" },
  { source: "b", target: "c" },
  { source: "c", target: "a" },
];
const listening = () => ({
  onnodeclick: vi.fn(),
  onnodecontextmenu: vi.fn(),
});

const entries = () => [
  ...document.querySelectorAll<HTMLElement>("details > ul > li"),
];
const settled = async () => {
  flushSync();
  await tick();
  await new Promise((done) => setTimeout(done));
};
// An entry by its node, a list by its class, anything else by its name
function on(): string {
  const element = document.activeElement as HTMLElement;
  if (element.classList.contains("skg-item"))
    return `entry ${element.querySelector("bdi")!.textContent.trim()}`;
  if (element.classList.contains("skg-list")) return "the list";
  if (element.classList.contains("skg")) return "the view";
  if (element.tagName === "SUMMARY") return "the summary";
  if (element === document.body) return "nothing";
  const name = element.getAttribute("aria-label");
  return `${element.localName} ${name ?? element.textContent.trim()}`;
}

async function text(props: Partial<GraphViewProps>) {
  const view = render(GraphView, {
    ...{ nodes: NODES, edges: RING, label: "Anatomy" },
    ...props,
  });
  await waitFor(() => expect(entries()).toHaveLength(3));
  return async (more: Partial<GraphViewProps>) => {
    await view.rerender(more);
    await settled();
  };
}

const without = (...gone: GraphNode[]) => ({
  nodes: NODES.filter((node) => !gone.includes(node)),
  edges: [],
});
const name = (of: string) => () => ownButton(of)!;
const actions = (of: string) => () => ownButton(`Actions for ${of}`)!;
const link = (entry: number) => () =>
  entries()[entry].querySelector<HTMLElement>(".skg-link")!;
const LUNG = { nodes: [{ id: "d", label: "Lung" }], edges: [] };

test.each<[string, () => HTMLElement, Partial<GraphViewProps>, string]>([
  [
    "its name button goes with its entry",
    name("Organ"),
    without(organ),
    "entry Chest",
  ],
  [
    "its name button goes with the last entry",
    name("Chest"),
    without(chest),
    "entry Organ",
  ],
  [
    "its actions button goes with its entry",
    actions("Organ"),
    without(organ),
    "entry Chest",
  ],
  ["its link goes with its entry", link(1), without(organ), "entry Chest"],
  [
    "its entry and all after it go",
    name("Organ"),
    without(organ, chest),
    "entry Heart",
  ],
  ["the link goes with its edge", link(1), { edges: [] }, "entry Organ"],
  [
    "the actions button alone goes",
    actions("Organ"),
    { onnodecontextmenu: undefined },
    "entry Organ",
  ],
  [
    "the name button alone goes",
    name("Organ"),
    { onnodeclick: undefined },
    "entry Organ",
  ],
  ["other nodes take the place of all", name("Organ"), LUNG, "the list"],
  [
    "all nodes are hidden",
    name("Organ"),
    { showNode: () => false },
    "the view",
  ],
  [
    "all nodes are hidden under a link",
    link(1),
    { showNode: () => false },
    "the view",
  ],
])(
  "where %s, the focus is on no button, and Enter and Space run nothing",
  async (_, held, change, to) => {
    const on_ = listening();
    const update = await text(on_);
    held().focus();
    expect(document.activeElement).toBe(held());
    await update(change);
    expect(on()).toBe(to);
    const open = document.querySelector("details")?.open;
    for (const key of ["Enter", " "]) {
      await fireEvent.keyDown(document.activeElement!, { key });
      await fireEvent.keyUp(document.activeElement!, { key });
    }
    expect(on_.onnodeclick).not.toHaveBeenCalled();
    expect(on_.onnodecontextmenu).not.toHaveBeenCalled();
    expect(document.querySelector("details")?.open).toBe(open);
  },
);

test.each<[string, () => HTMLElement]>([
  ["a name button", name("Organ")],
  ["an actions button", actions("Organ")],
  ["a link", link(1)],
])(
  "%s keeps the focus where the entries are only reordered",
  async (_, held) => {
    const update = await text(listening());
    const element = held();
    element.focus();
    await update({ nodes: [chest, organ, heart] });
    expect(document.activeElement).toBe(element);
  },
);

const LABELS: Readonly<Record<string, string>> = {
  h: "Heart",
  v: "Heart valve",
  e: "Hearing",
  l: "Lung",
};
const nodesOf = (ids: string) =>
  [...ids].map((id) => ({ id, label: LABELS[id] }));

/** A search that has been asked for "hea" among these nodes */
async function searching(ids: string) {
  const onchoose = vi.fn<(node: { id: string }) => void>();
  const { container, rerender } = render(GraphSearch, {
    nodes: nodesOf(ids),
    onchoose,
  });
  const field = container.querySelector("input")!;
  field.focus();
  const type = (value: string) => fireEvent.input(field, { target: { value } });
  await type("hea");
  return {
    type,
    change: (now: string) => rerender({ nodes: nodesOf(now) }),
    press: (key: string) => fireEvent.keyDown(field, { key }),
    chosen: async () => {
      await fireEvent.keyDown(field, { key: "Enter" });
      return onchoose.mock.calls.map(([{ id }]) => id).join("");
    },
  };
}

test.each<[string, string, string[], string]>([
  ["another takes the place of the only match", "h", ["v"], ""],
  ["it has gone for a while and another is there", "h", ["l", "v"], ""],
  ["the first only match of two nodes is replaced", "hl", ["v"], ""],
  [
    "the only match that was left by other nodes is replaced",
    "hv",
    ["v", "e"],
    "",
  ],
  ["another takes the place of one that came only later", "l", ["h", "v"], ""],
  ["another has come twice in its place", "h", ["v", "e"], ""],
  ["the second of two is the only one that is left", "hv", ["v"], "v"],
  ["the same comes in a new object", "h", ["h"], "h"],
  ["the same comes back", "h", ["v", "h"], "h"],
  ["the same comes back after none", "h", ["l", "h"], "h"],
  ["nothing matched at the input and one comes", "l", ["h"], "h"],
])(
  "where %s, Enter chooses only what was the only match first",
  async (_, first, later, chosen) => {
    const search = await searching(first);
    for (const ids of later) await search.change(ids);
    await expect(search.chosen()).resolves.toBe(chosen);
  },
);

test("after the user has typed again Enter takes the only match there is by then", async () => {
  const search = await searching("h");
  await search.change("v");
  await search.type("heart");
  await expect(search.chosen()).resolves.toBe("v");
});

test("a match that is marked with an arrow key is chosen, also in the place of another", async () => {
  const search = await searching("h");
  await search.change("v");
  await search.press("ArrowDown");
  await expect(search.chosen()).resolves.toBe("v");
});

const keyAt = (name: string, key: string, when: number, repeat = false) => {
  const event = new KeyboardEvent(name, {
    ...{ key, repeat },
    ...{ bubbles: true, cancelable: true },
  });
  Object.defineProperty(event, "timeStamp", { value: when });
  return document.activeElement!.dispatchEvent(event);
};

test("Space on an entry, or on the view, that has got the focus does not scroll the page", async () => {
  const change = await text(listening());
  ownButton("Organ")!.focus();
  await change({ nodes: [heart, chest], edges: [] });
  expect(on()).toBe("entry Chest");
  expect(keyAt("keydown", " ", performance.now())).toBe(false);
  expect(keyAt("keydown", "Tab", performance.now())).toBe(true);
  await change({ showNode: () => false });
  expect(on()).toBe("the view");
  expect(keyAt("keydown", " ", performance.now())).toBe(false);
});

test("in the text Enter and Space that were pressed before the entry went do nothing on the button that Tab came to since", async () => {
  const change = await text(listening());
  ownButton("Organ")!.focus();
  const before = performance.now();
  await change({ nodes: [heart, chest], edges: [] });
  ownButton("Chest")!.focus();
  expect(keyAt("keydown", "Enter", before)).toBe(false);
  expect(keyAt("keydown", " ", before)).toBe(false);
  expect(keyAt("keyup", " ", before)).toBe(false);
  for (let i = 0; i < 3; i += 1)
    await new Promise((done) => requestAnimationFrame(done));
  expect(keyAt("keydown", "Enter", performance.now())).toBe(true);
  expect(keyAt("keydown", " ", performance.now())).toBe(true);
  expect(keyAt("keyup", " ", performance.now())).toBe(true);
});

test("a held Enter counts once on the buttons that lead past a long text and on its summary", async () => {
  await text(listening());
  const buttons = [...document.querySelectorAll<HTMLElement>("details > *")]
    .filter(({ localName }) => localName !== "ul")
    .filter(({ tabIndex }) => tabIndex >= 0);
  expect(buttons.length).toBeGreaterThan(0);
  for (const button of buttons) {
    button.focus();
    expect(keyAt("keydown", "Enter", performance.now())).toBe(true);
    expect(keyAt("keydown", "Enter", performance.now(), true)).toBe(false);
  }
});
