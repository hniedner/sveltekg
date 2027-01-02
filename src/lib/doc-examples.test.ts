// Every code block of README.md and docs/guide.md does what the text around it says. The text is the documents' own; the
// drawing only notes what it is asked for, and the packages this one does not depend on are stand-ins
// (test/doc-stand-ins). What a browser then shows is for site/browser/. The types: doc-types.test.ts
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/svelte";
import { createHash } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { flushSync, type Component } from "svelte";
import { afterAll, afterEach, expect, test, vi } from "vitest";
import {
  BLOCKS,
  codeOf,
  folder,
  ROOT,
  textOf,
  write,
} from "../../test/doc-blocks.ts";
import {
  aroundExample,
  KEYS,
  paneExample,
  pictureExample,
  pointedTable,
  styleExample,
} from "../../test/doc-fragments.ts";
import dagre from "../../test/doc-stand-ins/dagre.ts";
import { ANNOUNCER_STYLE } from "../../test/doc-stand-ins/kit-vite.ts";
import { drawings } from "../../test/drawn-graph.ts";
import type { GraphEdge, GraphNode, GraphStyle } from "./index.ts";
import { resolveStyles } from "./style.ts";
import type { shortShaders } from "./vite.ts";

const dir = folder("doc-examples");
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const NODES: GraphNode[] = [
  { id: "heart", label: "Heart", type: "organ" },
  { id: "chest", label: "Chest", type: "region" },
];
const EDGES: GraphEdge[] = [
  { source: "heart", target: "chest", type: "part_of" },
];

let written = 0;
async function load<Of>(code: string, kind = "svelte"): Promise<Of> {
  const file = write(dir, `example-${(written += 1)}.${kind}`, code);
  return ((await import(/* @vite-ignore */ file)) as { default: Of }).default;
}

/** Mounts an example and waits for its drawing */
async function mounted(code: string, props: object = {}) {
  const stage = await drawings();
  const Example = await load<Component<Record<string, unknown>>>(code);
  const view = render(Example, props as Record<string, unknown>);
  await stage.loaded();
  return { ...stage, container: view.container };
}

type Stage = Awaited<ReturnType<typeof mounted>>;

/** A click of the mouse on a node of the drawing */
function click(stage: Stage, node: GraphNode): void {
  const event = new MouseEvent("mousedown");
  stage.events().onPress({ node }, event, false);
  stage.events().onClick(event);
  flushSync();
}

function doubleClick(stage: Stage, node: GraphNode): void {
  click(stage, node);
  const event = new MouseEvent("mousedown");
  stage.events().onPress({ node }, event, false);
  stage.events().onDouble(event, () => undefined);
}

const entries = () =>
  [...document.querySelectorAll("details > ul > li")] as HTMLElement[];

/** The graph as text, opened: each entry's words, without its buttons' marks */
async function asText(): Promise<string[]> {
  await fireEvent.click(document.querySelector("summary")!);
  await waitFor(() => expect(entries().length).toBeGreaterThan(0));
  return entries().map((entry) => entry.textContent.replace(/\s+/g, " "));
}

const box = (name: string) =>
  screen.getByRole<HTMLInputElement>("checkbox", { name });

type Proof = (key: string) => void | Promise<void>;
type Statement = [says: string, proof: Proof];

const STATEMENTS: Record<(typeof KEYS)[keyof typeof KEYS], Statement> = {
  [KEYS.start]: [
    "the three nodes and how they are related are drawn and can be read",
    async (key) => {
      const stage = await mounted(codeOf(key));
      expect(stage.since()).toContain("show heart valve chest");
      expect(screen.getByRole("group", { name: "Anatomy" })).toBeTruthy();
      const [heart, valve, chest] = await asText();
      expect(heart).toMatch(
        /^ ?Heart.*located in.*Chest.*part of.*Heart valve/,
      );
      expect(valve).toMatch(/^ ?Heart valve.*part of.*Heart/);
      expect(chest).toMatch(/^ ?Chest.*located in.*Heart/);
    },
  ],
  [KEYS.parts]: [
    "a node chosen in the search is selected and flown to, and a layout that is chosen lays the graph out anew",
    async (key) => {
      const nodes = NODES.map((node) => ({ ...node, code: node.id }));
      const stage = await mounted(codeOf(key), { nodes, edges: EDGES });
      const field = screen.getByRole("combobox", { name: "Find a node" });
      field.focus();
      await fireEvent.input(field, { target: { value: "che" } });
      stage.since();
      await fireEvent.click(screen.getByRole("option", { name: "Chest" }));
      expect(stage.marked().selected).toEqual(["chest"]);
      expect(stage.since()).toContain("glide to chest");
      const before = { ...stage.spot("chest")! };
      await fireEvent.change(screen.getByLabelText("Layout"), {
        target: { value: "force" },
      });
      await waitFor(() => expect(stage.spot("chest")).not.toEqual(before));
    },
  ],
  [KEYS.installSh]: [
    "the package that is installed has this package's name",
    (key) => {
      const { name } = JSON.parse(textOf("package.json")) as { name: string };
      expect(codeOf(key).trim()).toBe(`npm install ${name}`);
    },
  ],
  [KEYS.stylesheet]: [
    "the stylesheet that is imported is one the package exports, also as it is published",
    async (key) => {
      const [, name, part] = /import "(@[^/]+\/[^/]+)\/([^"]+)"/.exec(
        codeOf(key),
      )!;
      const pack = JSON.parse(textOf("package.json")) as {
        name: string;
        exports: Record<string, string>;
        publishConfig: { exports: Record<string, { default: string }> };
      };
      expect(name).toBe(pack.name);
      expect(existsSync(`${ROOT}/${pack.exports[`./${part}`]}`)).toBe(true);
      expect(pack.publishConfig.exports[`./${part}`].default).toContain(part);
      await load(`${codeOf(key)}export default 0;\n`, "js");
    },
  ],
  [KEYS.pairs]: [
    "the drawing is given both colours of each pair, and the legend shows the one for a light ground",
    async (key) => {
      const stage = await mounted(codeOf(key), { nodes: NODES, edges: EDGES });
      const { nodes, edges } = stage.styled();
      expect(nodes[0].color).toEqual({ light: "#1d4ed8", dark: "#93c5fd" });
      expect(edges[0].color).toEqual({ light: "#4b5563", dark: "#d1d5db" });
      const legend = screen.getByRole("group", { name: "Legend" });
      const fill = legend.querySelector("svg path")!.getAttribute("fill");
      expect(fill).toBe("#1d4ed8");
    },
  ],
  [KEYS.words]: [
    "the words for the types stand in the legend and in the graph as text",
    async (key) => {
      await mounted(codeOf(key), { nodes: NODES, edges: EDGES });
      const legend = within(screen.getByRole("group", { name: "Legend" }));
      const listed = legend.getAllByRole("listitem");
      expect(listed.map((item) => item.textContent.trim())).toEqual([
        "Organ",
        "Body region",
        "part of",
      ]);
      const [heart, chest] = await asText();
      expect(heart).toMatch(/Heart, Organ.*part of.*Chest/);
      expect(chest).toMatch(/Chest, Body region.*part of.*Heart/);
    },
  ],
  [KEYS.notHolding]: [
    "the relation reads with its not in the legend and in the graph as text, and its lines are struck",
    async (key) => {
      const nodes = [
        { id: "plague", label: "Plague" },
        { id: "rash", label: "Rash" },
      ];
      const edges = [{ source: "plague", target: "rash", type: "excludes" }];
      const stage = await mounted(codeOf(key), { nodes, edges });
      const legend = within(screen.getByRole("group", { name: "Legend" }));
      const [entry] = legend.getAllByRole("listitem");
      expect(entry.textContent.trim()).toBe("does not have the finding");
      const [plague] = await asText();
      expect(plague).toMatch(/Plague.*does not have the finding.*Rash/);
      expect(stage.styled().edges[0].mark).toBe("struck");
    },
  ],
  [KEYS.ways]: [
    "the products stand beside the mills, a line goes level to them, and one that replaces another is dashed and curved",
    async (key) => {
      const nodes = [
        { id: "mill", label: "Mill", type: "mill" },
        { id: "old", label: "Old mill", type: "mill" },
        { id: "flour", label: "Flour", type: "product" },
      ];
      const edges = [
        { source: "mill", target: "flour" },
        { source: "mill", target: "old", type: "replaces" },
      ];
      const stage = await mounted(codeOf(key), { nodes, edges });
      await vi.dynamicImportSettled();
      flushSync();
      const [old, flour] = [stage.spot("old")!, stage.spot("flour")!];
      expect(flour.x).toBeGreaterThan(old.x + 80);
      expect(stage.styled().edges).toMatchObject([
        { path: "horizontal", line: "solid" },
        { path: "curved", line: "dashed" },
      ]);
    },
  ],
  [KEYS.wayOfAll]: [
    "`path` for all edges counts over `curved` of one type, and not over a `path` of one",
    async () => {
      const graphStyle = await load<GraphStyle>(styleExample(), "ts");
      const edges = ["replaces", "follows", "other"].map((type) => ({
        ...{ source: "a", target: "b", type },
      }));
      const styles = resolveStyles({ nodes: [], edges }, { graphStyle });
      expect(styles.edges.map(({ path }) => path)).toEqual([
        "horizontal",
        "curved",
        "horizontal",
      ]);
    },
  ],
  [KEYS.boxes]: [
    "the boxes read with their notes, and the layout puts them in a row by their sizes",
    async (key) => {
      const nodes = [
        { id: "cyst", label: "Cyst", type: "term", data: { code: 3367 } },
        { id: "ulcer", label: "Ulcer of the skin", type: "term" },
      ];
      const stage = await mounted(codeOf(key), { nodes, edges: [] });
      await vi.dynamicImportSettled();
      flushSync();
      const [cyst] = await asText();
      expect(cyst).toContain("Cyst, 3367");
      // Side by side, their tops on one line
      const [one, other] = [stage.spot("cyst")!, stage.spot("ulcer")!];
      expect(other.x).toBeGreaterThan(one.x + 50);
      expect(other.y).toBeLessThan(one.y + 30);
    },
  ],
  [KEYS.rules]: [
    "the type gives the shape, the status the colour, the uses the size, and the sources a line's width",
    async (key) => {
      const stage = await mounted(codeOf(key));
      const { nodes, edges } = stage.styled();
      expect(nodes).toMatchObject([
        { shape: "square", color: "#15803d", size: 16.08 },
        { shape: "diamond", color: "#b45309", size: 6.84 },
      ]);
      expect(edges[0].width).toBeCloseTo(1 + (4 * 6) / 19, 6);
    },
  ],
  [KEYS.look]: [
    "a look that is saved comes back, one that cannot be used is told and changes nothing, and what is left out is told",
    async (key) => {
      const bone = { id: "rib", label: "Rib", type: "bone" };
      const nodes = [...NODES, bone];
      const stored = vi.spyOn(Storage.prototype, "getItem");
      await mounted(codeOf(key), { nodes, edges: EDGES });
      const press = (name: string) =>
        fireEvent.click(screen.getByRole("button", { name }));
      const shown = (count: number) =>
        expect(
          screen.getByText(new RegExp(`^Graph as text: ${count} node`)),
        ).toBeTruthy();
      const status = () =>
        document.querySelector('p[role="status"]')!.textContent;
      shown(2);
      await press("Save");
      await press("Load");
      expect(stored.mock.results[0].value).toContain('"version":1');
      expect(status()).toBe("");
      shown(2);
      stored.mockReturnValue('{"version":1,"hidden":"bone"}');
      await press("Load");
      expect(status()).toMatch(/hidden/);
      shown(2);
      stored.mockReturnValue('{"version":1,"hiden":{"node":["bone"]}}');
      await press("Load");
      expect(status()).toBe("Left out: hiden");
      shown(3);
      localStorage.clear();
    },
  ],
  [KEYS.hiding]: [
    "a press in the legend hides a type in the graph and for the search, and another one shows it again",
    async (key) => {
      await mounted(codeOf(key), { nodes: NODES, edges: EDGES });
      const found = async (query: string) => {
        const field = screen.getByRole("combobox");
        await fireEvent.input(field, { target: { value: query } });
        return screen.queryAllByRole("option").length;
      };
      const organ = screen.getByRole("button", { name: "organ" });
      expect(await found("heart")).toBe(1);
      await fireEvent.click(organ);
      expect(organ.getAttribute("aria-pressed")).toBe("false");
      expect(screen.getByText("Graph as text: 1 node, 0 edges")).toBeTruthy();
      expect(await found("heart")).toBe(0);
      await fireEvent.click(organ);
      expect(screen.getByText("Graph as text: 2 nodes, 1 edge")).toBeTruthy();
      cleanup();
      // A type that is a number: the legend has it as a text, from the names in graphStyle
      const numbered = NODES.map((node, i) => ({ ...node, type: i }));
      const code = codeOf(key).replace("organ:", "0:");
      await mounted(code, { nodes: numbered, edges: EDGES });
      await fireEvent.click(screen.getByRole("button", { name: "0" }));
      expect(screen.getByText("Graph as text: 1 node, 0 edges")).toBeTruthy();
      expect(await found("heart")).toBe(0);
    },
  ],
  [KEYS.properties]: [
    "category, number and weight of evidence give colour, shape, size and width, never beyond their ranges",
    async (key) => {
      const node = (id: string, status: string, uses: number) => ({
        id,
        label: id,
        data: { status, uses },
      });
      const nodes = [
        node("none", "approved", 0),
        node("half", "draft", 250),
        node("most", "approved", 9000),
      ];
      const edges = [1, 20, 90].map((sources) => ({
        source: "none",
        target: "half",
        type: `${sources}`,
        data: { sources },
      }));
      const stage = await mounted(codeOf(key), { nodes, edges });
      const { nodes: looks, edges: lines } = stage.styled();
      expect(looks.map((look) => [look.color, look.shape, look.size])).toEqual([
        ["#15803d", "circle", 6],
        ["#b45309", "diamond", 12],
        ["#15803d", "circle", 18],
      ]);
      expect(lines.map((line) => line.width)).toEqual([1, 5, 5]);
      const listed = [
        ...stage.container.querySelectorAll("ul:not([class]) > li"),
      ];
      expect(listed.map((item) => item.textContent.trim())).toEqual([
        "approved",
        "draft",
      ]);
    },
  ],
  [KEYS.ownLayout]: [
    "each node stands where the layout library (a stand-in for dagre) has it, its y turned: sources on top",
    async (key) => {
      const edges = [...EDGES, { ...EDGES[0], type: "another" }];
      const laid = vi.spyOn(dagre, "layout");
      const stage = await mounted(codeOf(key), { nodes: NODES, edges });
      expect(stage.spot("heart")!.y).toBeGreaterThan(stage.spot("chest")!.y);
      // Every edge is the library's to see, two between the same nodes too
      expect(laid.mock.calls[0][0].edges.size).toBe(2);
    },
  ],
  [KEYS.open]: [
    "a double click adds the neighbours and has them fitted, with each relation between the same two, and opening a node again adds nothing",
    async (key) => {
      const [heart, chest] = NODES;
      const [lung, liver] = ["lung", "liver"].map((id) => ({ id, label: id }));
      const inChest = { source: "lung", target: "chest", type: "part_of" };
      const near = { ...EDGES[0], label: "close to" };
      const byLiver = { source: "liver", target: "heart", type: "part_of" };
      const around: Record<string, object> = {
        heart: { nodes: [chest, liver], edges: [...EDGES, byLiver] },
        chest: { nodes: [heart, lung], edges: [...EDGES, near, inChest] },
      };
      const load = vi.fn((id: string) => Promise.resolve(around[id]));
      // A node that is given twice is left out of the drawing, and warned of
      const warned = vi.spyOn(console, "warn");
      const stage = await mounted(codeOf(key), { load });
      const summary = () =>
        document.querySelector("summary")!.textContent.trim();
      doubleClick(stage, heart);
      await waitFor(() =>
        expect(summary()).toBe("Graph as text: 3 nodes, 2 edges"),
      );
      for (const times of [1, 2]) {
        stage.since();
        doubleClick(stage, chest);
        await waitFor(() => expect(load).toHaveBeenCalledTimes(1 + times));
        // What is in view is the opened node with its neighbours, not the whole graph
        const heard: string[] = [];
        await waitFor(() => {
          heard.push(...stage.since());
          expect(heard.filter((one) => one.startsWith("fit ")).at(-1)).toMatch(
            /^fit (?=.*chest)(?=.*heart)(?=.*lung)/,
          );
        });
        expect(summary()).toBe("Graph as text: 4 nodes, 4 edges");
        expect(warned).not.toHaveBeenCalled();
      }
    },
  ],
  [KEYS.menu]: [
    "the menu's item acts on the very node the menu was opened for, and the menu closes",
    async (key) => {
      const expand = vi.fn();
      await mounted(codeOf(key), { nodes: NODES, edges: EDGES, expand });
      await asText();
      for (const node of [NODES[1], NODES[0]]) {
        await fireEvent.click(
          screen.getByRole("button", {
            name: `Actions for ${node.label}`,
          }),
        );
        const menu = screen.getByRole("menu", { name: node.label });
        await fireEvent.click(
          within(menu).getByRole("menuitem", { name: "Expand" }),
        );
        expect(expand.mock.lastCall![0]).toBe(node);
        expect(screen.queryByRole("menu")).toBeNull();
      }
    },
  ],
  [KEYS.edges]: [
    "a query across a part of its line finds the edge, and both its nodes are marked and in view",
    async (key) => {
      // To have all nodes in view would be to show the whole graph
      const nodes = [...NODES, { id: "arm", label: "Arm" }];
      const stage = await mounted(codeOf(key), { nodes, edges: EDGES });
      const field = screen.getByRole("combobox");
      field.focus();
      await fireEvent.input(field, { target: { value: "part_of che" } });
      stage.since();
      await fireEvent.click(
        screen.getByRole("option", { name: /Heart\W+part_of\W+Chest/ }),
      );
      expect(stage.marked().selected).toEqual(["heart", "chest"]);
      expect(stage.since().join()).toMatch(/fit (?=.*heart)(?=.*chest)/);
    },
  ],
  [KEYS.table]: [
    "with a stand-in for SvelteDT: selection and what is shown are one for the table and the graph",
    async (key) => {
      const stage = await mounted(codeOf(key));
      await fireEvent.click(box("Heart"));
      expect(stage.marked().selected).toEqual(["heart"]);
      click(stage, { id: "chest", label: "Chest" });
      expect(box("Chest").checked).toBe(true);
      await fireEvent.click(box("All rows"));
      expect(stage.marked().selected).toEqual(["heart", "valve", "chest"]);
      await fireEvent.click(box("All rows"));
      expect(stage.marked().selected).toEqual([]);
      const before = { ...stage.spot("heart")! };
      await fireEvent.click(box("Parts"));
      expect(
        screen.queryByRole("checkbox", { name: "Heart valve" }),
      ).toBeNull();
      expect(document.querySelector("summary")!.textContent.trim()).toBe(
        "Graph as text: 2 nodes, 1 edge",
      );
      expect(stage.spot("heart")).toEqual(before);
    },
  ],
  [KEYS.pointed]: [
    "with a stand-in for SvelteDT: pointing on either side marks the other",
    async () => {
      const stage = await mounted(pointedTable());
      const row = () => box("Chest").closest("tr")!;
      await fireEvent.pointerEnter(row());
      expect(stage.given()).toBe("chest");
      await fireEvent.pointerLeave(row());
      expect(stage.given()).toBeUndefined();
      stage.point({ id: "chest", label: "Chest" });
      flushSync();
      expect(row().getAttribute("aria-current")).toBe("true");
      stage.point();
      flushSync();
      expect(row().getAttribute("aria-current")).toBe("false");
    },
  ],
  [KEYS.lines]: [
    "a row and its line are chosen and pointed at together",
    async (key) => {
      const stage = await mounted(codeOf(key));
      const row = screen.getByRole("button", {
        name: "Heart valve, part of, Heart",
      });
      const edge = {
        id: "r1",
        source: "valve",
        target: "heart",
        label: "part of",
      };
      await fireEvent.click(row);
      expect(stage.lines()).toEqual([["r1"], undefined]);
      stage.events().onPress({ edge }, new MouseEvent("mousedown"), false);
      stage.events().onClick(new MouseEvent("mouseup"));
      flushSync();
      expect(row.getAttribute("aria-pressed")).toBe("false");
      await fireEvent.pointerEnter(row.closest("tr")!);
      expect(stage.lines()).toEqual([[], "r1"]);
      await fireEvent.pointerLeave(row.closest("tr")!);
      stage.pointLine(edge);
      flushSync();
      expect(row.closest("tr")!.getAttribute("aria-current")).toBe("true");
    },
  ],
  [KEYS.around]: [
    "a node and its neighbours, either way, are what the view fits",
    async () => {
      const around = await load<(...of: unknown[]) => void>(
        aroundExample(),
        "ts",
      );
      const graph = { fitNodes: vi.fn<(ids: readonly string[]) => void>() };
      const edges = [
        { source: "a", target: "b" },
        { source: "c", target: "a" },
        { source: "c", target: "d" },
      ];
      around(graph, edges, "a");
      expect(new Set(graph.fitNodes.mock.lastCall![0])).toEqual(
        new Set(["a", "b", "c"]),
      );
    },
  ],
  [KEYS.picture]: [
    "a PNG of the whole graph is downloaded as graph.png",
    async () => {
      const save = await load<(graph: unknown) => Promise<void>>(
        pictureExample(),
        "ts",
      );
      const toPng = vi.fn(() => Promise.resolve(new Blob(["png"])));
      const blobs: unknown[] = [];
      vi.spyOn(URL, "createObjectURL").mockImplementation((of) => {
        blobs.push(of);
        return "blob:picture";
      });
      const revoke = vi.spyOn(URL, "revokeObjectURL");
      const saved: string[] = [];
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
        function (this: HTMLAnchorElement) {
          saved.push(`${this.download} ${this.href}`);
        },
      );
      await save({ toPng });
      expect(toPng.mock.calls).toEqual([[{ whole: true }]]);
      expect(blobs).toEqual([await toPng.mock.results[0].value]);
      expect(saved).toEqual(["graph.png blob:picture"]);
      expect(revoke.mock.calls).toEqual([["blob:picture"]]);
    },
  ],
  [KEYS.paneCss]: [
    "the rule reaches the pane that holds the graph, gives it a height and tells the graph to take all of it",
    async (key) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(codeOf(key));
      const [rule] = sheet.cssRules as unknown as CSSStyleRule[];
      const stage = await mounted(paneExample(), {
        nodes: NODES,
        edges: EDGES,
      });
      // The share is one of the element around the graph
      const around = stage.container.querySelector(".skg")!.parentElement!;
      expect(around.matches(rule.selectorText)).toBe(true);
      expect(rule.style.getPropertyValue("--skg-height")).toBe("100%");
      expect(rule.style.height).not.toBe("");
    },
  ],
  [KEYS.pane]: [
    "the graph in a pane is a hierarchy, the ranks side by side or one over the other",
    async () => {
      const onlyRanks = { nodes: NODES, edges: EDGES };
      const stage = await mounted(paneExample(), onlyRanks);
      const [child, parent] = ["heart", "chest"].map((id) => stage.spot(id)!);
      // From child to parent: the parent is on top or at the left, in line with its only child
      expect(parent.y > child.y || parent.x < child.x).toBe(true);
      expect(parent.y === child.y || parent.x === child.x).toBe(true);
    },
  ],
  [KEYS.shortShaders]: [
    "the plugin stands beside Svelte's own, and takes a comment out of a program",
    async (key) => {
      type Plugin = ReturnType<typeof shortShaders>;
      const { plugins } = await load<{ plugins: Plugin[] }>(codeOf(key), "js");
      expect(plugins).toHaveLength(2);
      const file = "/app/node_modules/sigma/dist/sigma.esm.js";
      const program = String.raw`"a;\n  // why\n  b;\n"`;
      const short = plugins[0].transform.handler(program, file);
      expect(short?.code).toBe(String.raw`"a;\nb;\n"`);
    },
  ],
  [KEYS.policy]: [
    "with stand-ins for SvelteKit: the policy lets the style of its route announcer, and no other",
    async (key) => {
      const config = await load<{
        plugins: {
          config: { csp: { directives: Record<string, string[]> } };
        }[];
      }>(codeOf(key), "js");
      const { directives } = config.plugins[0].config.csp;
      const hash = createHash("sha256")
        .update(ANNOUNCER_STYLE)
        .digest("base64");
      expect(directives["style-src-attr"]).toEqual([
        "unsafe-hashes",
        `sha256-${hash}`,
      ]);
      expect(directives["style-src"]).toEqual(["self"]);
    },
  ],
};

test("every code block of the documents has a statement, and every statement a block", () => {
  expect(BLOCKS.map(({ key }) => key).sort()).toEqual(
    Object.keys(STATEMENTS).sort(),
  );
});

const EXAMPLES = Object.entries(STATEMENTS).map(
  ([key, [says, proof]]) => [key, says, proof] as const,
);

test.each(EXAMPLES)("%s: %s", async (key, _, proof) => {
  expect.hasAssertions();
  await proof(key);
});
