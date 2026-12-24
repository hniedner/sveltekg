<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type LayoutFunction,
  } from "@coding_doc/sveltekg";

  // The pages about labels, synthetic data. ?case=labels-text-… has one node that is not seen, with the label the name
  // after the dash stands for. ?case=labels-crowd has 20 by 20 nodes, labels-pair two of them with a label that lies over
  // the other node, labels-drop two whose labels have no room side by side, labels-long one with a long label,
  // labels-curve a curved edge, labels-parallel two edges, labels-loop a loop, labels-force and labels-grow a graph that
  // moves. But for the first, the labels are orange, which nothing else on the page is. The labels-ways… pages are about
  // the three ways of labels, which `labels` in the address or a button chooses: -one has one node, -edge an edge with a
  // label, -cross two edges that cross, -tree a tree with names. The specs call the graph's methods as `window.graph`.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page).replace("labels-", "");

  const TEXTS: Record<string, string> = {
    arabic: "القلب البشري",
    "arabic-number": "القلب (12)",
    hebrew: "לב האדם",
    "hebrew-stop": "לב האדם.",
    devanagari: "हृदय और क्षेत्र",
    thai: "หัวใจที่นี่",
    japanese: "心臓の働き",
    korean: "심장과 폐",
    greek: "Καρδιά και πνεύμονας",
    cyrillic: "Сердце и лёгкие",
    german: "Auflage der Hoffläche",
    accent: "Cafe\u0301 re\u0301sume\u0301",
    emoji: "Herz 👩‍⚕️ 🫀",
  };
  const LONG = "A label that is a good deal longer than two hundred pixels are";

  interface Data {
    nodes: GraphNode[];
    edges: GraphEdge[];
    style?: GraphStyle;
    layout?: "grid" | "force" | "hierarchy" | LayoutFunction;
  }
  const node = (id: string, label = ""): GraphNode => ({ id, label });
  // Places of the application's own, with a node without a label far to the right: so that the others are about as many
  // pixels apart as units
  const spread = (
    near: Record<string, [number, number]>,
  ): { nodes: GraphNode[]; layout: LayoutFunction } => ({
    nodes: [...Object.keys(near), "far"].map((id) => node(id)),
    layout: () =>
      new Map(
        Object.entries({ ...near, far: [1200, 0] }).map(([id, [x, y]]) => [
          id,
          { x, y },
        ]),
      ),
  });
  const named = (
    { nodes, layout }: ReturnType<typeof spread>,
    labels: Record<string, string>,
  ) => ({
    nodes: nodes.map(({ id }) => node(id, labels[id])),
    layout,
  });
  const under = (parent: string, ...ids: string[]): GraphEdge[] =>
    ids.map((id) => ({ source: id, target: parent }));
  const numbered = (count: number, name: string) =>
    Array.from({ length: count }, (_, i) => node(`n${i}`, `${name} ${i}`));

  const COLOURS: Record<string, string> = {
    n0: "#0000d0",
    n1: "#00a000",
    n20: "#d000d0",
    added: "#00a0a0",
  };
  const tree = {
    nodes: [node("n0", "Zero"), node("n1", "One"), node("n2"), node("n3")],
    edges: [...under("n0", "n1", "n2"), ...under("n1", "n3")],
  };
  // Two nodes that fill the width of the view
  const apart: LayoutFunction = () =>
    new Map([
      ["n0", { x: 0, y: 0 }],
      ["n1", { x: 1, y: 0 }],
    ]);
  const pages: Record<string, Data> = {
    crowd: {
      nodes: numbered(400, "Concept"),
      edges: under("n0", "n1", "n2", "n3"),
      layout: "grid",
    },
    // No side of the first has room for its label: singled out, it lies over the node at its right
    pair: {
      ...named(
        spread({
          n0: [0, 0],
          n1: [60, 0],
          left: [-60, 0],
          over: [0, 30],
          under: [0, -30],
        }),
        { n0: "MMMMMMMM" },
      ),
      edges: [],
      style: { node: { size: 20 } },
    },
    // Nor of the second here, until it is taken away from the others
    drop: {
      ...named(
        spread({
          n0: [60, 0],
          n1: [0, 0],
          left: [-60, 0],
          over: [0, 30],
          under: [0, -30],
        }),
        { n0: "MMMMMMMM", n1: "MMMMMMMM" },
      ),
      edges: [],
    },
    parallel: {
      nodes: [node("n0"), node("n1")],
      edges: ["MMMM", ""].map((label) => ({
        source: "n0",
        target: "n1",
        label,
      })),
      style: { edge: { width: 6, color: "#999999" } },
      // Far apart, so that the edges are well beside the straight line
      layout: apart,
    },
    loop: {
      nodes: [node("n0"), node("n1")],
      layout: "grid",
      edges: [{ source: "n0", target: "n0", label: "MMMM" }],
      style: { edge: { width: 6, color: "#999999" } },
    },
    // Its label is too long for two lines, and nodes beside, over and under those leave no room for more: at rest it is
    // cut
    long: {
      ...named(
        spread({
          n0: [0, 0],
          right: [280, 0],
          over: [100, 40],
          under: [100, -40],
          left: [-45, 0],
        }),
        { n0: `${LONG}, and ${LONG.toLowerCase()} too` },
      ),
      edges: [],
    },
    curve: {
      nodes: [node("n0"), node("n1")],
      edges: [{ source: "n0", target: "n1", label: "MMMM" }],
      style: { edge: { curved: true, width: 6, color: "#999999" } },
      layout: apart,
    },
    force: {
      nodes: numbered(40, "Node"),
      edges: Array.from({ length: 39 }, (_, i) => ({
        source: `n${i + 1}`,
        target: `n${Math.floor(i / 3)}`,
      })),
      layout: "force",
    },
    grow: { ...tree, layout: "hierarchy" },
  };
  // Two edges that cross at a quarter of the first
  const across: LayoutFunction = () =>
    new Map([
      ["n0", { x: 0, y: 0 }],
      ["n1", { x: 400, y: 0 }],
      ["top", { x: 100, y: 100 }],
      ["foot", { x: 100, y: -100 }],
    ]);
  Object.assign(pages, {
    "ways-one": {
      nodes: [node("n0", "o . . . . . o")],
      edges: [],
      layout: "grid",
    },
    "ways-edge": {
      nodes: [node("n0"), node("n1")],
      edges: [{ source: "n0", target: "n1", label: "llllllll" }],
      layout: apart,
    },
    "ways-cross": {
      nodes: [node("n0"), node("n1"), node("top"), node("foot")],
      edges: [
        { source: "n0", target: "n1" },
        { source: "top", target: "foot", type: "crossing" },
      ],
      style: {
        edge: { color: "#999999", width: 4 },
        edgeTypes: { crossing: { color: "#ff0000", width: 8 } },
      },
      layout: across,
    },
    "ways-tree": {
      nodes: numbered(15, "Concept"),
      edges: Array.from({ length: 14 }, (_, i) => ({
        source: `n${i + 1}`,
        target: `n${Math.floor(i / 2)}`,
      })),
      layout: "hierarchy",
    },
  } satisfies Record<string, Data>);
  const isWays = page.startsWith("ways-");
  type Ways = "off" | "plain" | "pills";
  let labels = $state(
    (new URLSearchParams(location.search).get("labels") ?? undefined) as
      Ways | undefined,
  );
  let graph = $state<{ toPng(options?: object): Promise<Blob> }>();
  onMount(() => void Object.assign(window, { graph }));

  const text = TEXTS[page.replace("text-", "")];
  const first: Data =
    text === undefined
      ? pages[page]
      : {
          nodes: [node("n9", text)],
          edges: [],
          style: { node: { color: "#00000000" } },
        };

  let data = $state.raw(first);
  // The usual border of a selected node is orange too
  const graphStyle: GraphStyle = {
    ...first.style,
    states: { node: { selected: { borderColor: "#111827" } } },
  };
  let selected = $state.raw<string[]>([]);
  let spotlight = $state<string>();
  let large = $state(false);
  const events = $state<string[]>([]);
  // The buttons over the drawing have words of this page
  const words = {
    zoomIn: "Closer",
    zoomOut: "Further",
    fit: "All of it",
  };

  const buttons: [string, () => void][] = [
    ["Select the first", () => (selected = ["n0"])],
    ["Select nothing", () => (selected = [])],
    ["Spotlight the last", () => (spotlight = data.nodes.at(-1)!.id)],
    ["Larger font", () => (large = true)],
    [
      "Grow",
      () =>
        (data = {
          ...data,
          nodes: [
            ...tree.nodes,
            node("added", "New"),
            ...["m0", "m1", "m2", "m3"].map((id) => node(id)),
          ],
          edges: [
            ...tree.edges,
            ...under("n1", "added", "m0", "m1", "m2", "m3"),
          ],
        }),
    ],
  ];
</script>

<main class={{ "drawing-first": isWays }}>
  <h1>SvelteKG test site: labels</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  {#if isWays}
    {#each ["off", "plain", "pills"] as const as way (way)}
      <button type="button" onclick={() => (labels = way)}>Labels {way}</button>
    {/each}
  {/if}
  <div class={["drawn", { "orange-labels": text === undefined, large }]}>
    <GraphView
      bind:this={graph}
      {labels}
      nodes={data.nodes}
      edges={data.edges}
      label="Labels"
      layout={data.layout}
      {graphStyle}
      nodeStyle={({ id }: GraphNode) =>
        id in COLOURS ? { color: COLOURS[id] } : undefined}
      controls={page === "long"}
      {selected}
      {spotlight}
      messages={words}
      onnodeclick={({ id }: GraphNode) => events.push(`click ${id}`)}
    />
  </div>
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
