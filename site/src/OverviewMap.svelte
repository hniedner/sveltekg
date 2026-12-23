<script lang="ts">
  import { onMount, untrack, type Component, type Snippet } from "svelte";
  import * as kit from "@coding_doc/sveltekg";
  import type {
    GraphEdge,
    GraphNode,
    GraphStyle,
    GraphViewProps,
    PictureOptions,
  } from "@coding_doc/sveltekg";

  // The pages about the overview map, synthetic data. ?case=map has it where the package puts it, with a button of the
  // page's own over the drawing too; map-narrow is the same 300 pixels wide. In the others the page's own rule puts the map
  // to the right of the drawing, so that a screenshot of one has nothing of the other: map-beside, map-words with a name
  // of the page's own, map-settle with a tree that settles before the eyes, map-many with 2,000 nodes. The colours of
  // the nodes stand out little from white and there are no labels: what is darker is no part of the graph. The package's
  // own buttons are only where the map is over the drawing.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page).replace(/^map-?/, "");
  const isOver = page === "" || page === "narrow";

  interface Moving {
    fit(): void;
    flyTo(id: string): void;
    zoomIn(): void;
    zoomOut(): void;
    toPng(options?: PictureOptions): Promise<Blob>;
  }
  // As the package is to be, whose types may not say so yet
  const Graph = kit.GraphView as unknown as Component<
    GraphViewProps & { children?: Snippet },
    Moving
  >;
  const { GraphMinimap } = kit as unknown as { GraphMinimap?: Component };

  const COLOURS: Record<string, string> = {
    a: "#f0a000",
    b: "#00c0c0",
    c: "#ff70ff",
    d: "#70d000",
    e: "#90a8ff",
    f: "#ff9080",
    added: "#c0a060",
  };
  const node = (id: string): GraphNode => ({ id, label: "" });

  interface Data {
    nodes: GraphNode[];
    edges: GraphEdge[];
  }
  const few: Data = {
    nodes: ["a", "b", "c", "d", "e", "f"].map(node),
    edges: [],
  };
  const PLACES: Record<string, [number, number]> = {
    a: [-300, 150],
    b: [300, 130],
    c: [-280, -150],
    d: [300, -150],
    e: [0, 0],
    f: [-40, -60],
    added: [430, 40],
  };

  // Each node but the first under one of an earlier third. Those with a colour come last, so none is drawn over them
  const tree = [...Array.from({ length: 116 }, (_, i) => `n${i}`), ..."abcd"];
  const settling: Data = {
    nodes: tree.map(node),
    edges: tree.slice(1).map((id, i) => ({
      source: id,
      target: tree[Math.floor(i / 3)],
    })),
  };

  const COLUMNS = 50;
  const many: Data = {
    nodes: Array.from({ length: 2000 }, (_, i) => node(`n${i}`)),
    edges: [],
  };

  const first = { settle: settling, many }[page] ?? few;
  const placeOf = (id: string, index: number): [number, number] =>
    page === "many"
      ? [12 * (index % COLUMNS), -12 * Math.floor(index / COLUMNS)]
      : PLACES[id];
  const placed = ({ nodes }: { nodes: readonly GraphNode[] }) =>
    new Map(
      nodes.map(({ id }, index) => {
        const [x, y] = placeOf(id, index);
        return [id, { x, y }] as const;
      }),
    );

  const graphStyle: GraphStyle = {
    node: { size: page === "many" ? 4 : 10, color: "#dddddd" },
    edge: { color: "#dddddd" },
    states: { node: { muted: { color: COLOURS.added } } },
  };

  let data = $state.raw(first);
  let hidden = $state<string>();
  let repainted = $state<string>();
  let spotlight = $state<string>();
  let hasMap = $state(true);
  let graph = $state<Moving>();
  const events = $state<string[]>([]);

  const showNode = ({ id }: GraphNode) => id !== hidden;
  const nodeStyle = ({ id }: GraphNode) =>
    id === repainted ? { color: COLOURS.added } : { color: COLOURS[id] };

  onMount(() => void Object.assign(window, { graph }));

  const buttons: [string, () => void][] = [
    ["Hide c", () => (hidden = "c")],
    ["Paint e", () => (repainted = "e")],
    ["Spotlight a", () => (spotlight = "a")],
    [
      "Add a node",
      () => (data = { ...data, nodes: [...data.nodes, node("added")] }),
    ],
    ["Empty the data", () => (data = { nodes: [], edges: [] })],
    ["Fill the data", () => (data = first)],
    ["Closer", () => graph?.zoomIn()],
    ["All of it", () => graph?.fit()],
    ["Map on or off", () => (hasMap = !hasMap)],
  ];
</script>

<main>
  <div
    class={[
      page === "narrow" ? "narrow" : "at-corner",
      !isOver && "map-beside",
    ]}
  >
    <Graph
      bind:this={graph}
      nodes={data.nodes}
      edges={data.edges}
      label="Mapped"
      layout={page === "settle" ? "force" : placed}
      {graphStyle}
      {nodeStyle}
      {showNode}
      {spotlight}
      controls={isOver}
      messages={page === "words"
        ? ({ overview: "Alles auf einen Blick" } as object)
        : undefined}
      onnodeclick={({ id }: GraphNode) => events.push(`click ${id}`)}
      onnodedblclick={({ id }: GraphNode) => events.push(`double click ${id}`)}
      onbackgroundclick={() => events.push("background")}
      onnodecontextmenu={({ id }: GraphNode) => events.push(`menu ${id}`)}
      onbackgroundcontextmenu={() => events.push("menu")}
    >
      {#if GraphMinimap && hasMap}
        <GraphMinimap />
      {/if}
      {#if isOver}
        <button
          type="button"
          class="own-child"
          onclick={() => events.push("the page's own")}
        >
          The page's own
        </button>
      {/if}
    </Graph>
  </div>
  <h1>SvelteKG test site: the overview map</h1>
  {#each buttons as [name, act] (name)}
    <button type="button" onclick={act}>{name}</button>
  {/each}
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
</main>
