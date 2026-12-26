<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
    type GraphStyle,
    type NodeStyle,
  } from "@coding_doc/sveltekg";

  // The pages about the picture of the drawing, synthetic data, at the corner of the page so that a screenshot of the
  // drawing begins with a whole pixel. ?case=png-look has one of each: shapes, borders, edges, labels, a selected node and
  // a muted one; png-controls is the same with the buttons over it. png-early asks for two pictures before there is a
  // drawing, from an effect. png-crowd has so many large nodes that they are drawn smaller until the view is closer, and
  // can grow beyond the view. png-low is a wide drawing of 40 pixels' height. The specs call the graph's methods as
  // `window.graph`.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page).replace("png-", "");

  interface Data {
    nodes: GraphNode[];
    edges: GraphEdge[];
    places: Record<string, [number, number]>;
    style?: GraphStyle;
    selected?: string[];
    spotlight?: string;
  }

  const look: Data = {
    nodes: [
      { id: "heart", label: "Heart" },
      { id: "lung", label: "Lung" },
      { id: "chest", label: "Chest" },
      { id: "far", label: "Far away" },
    ],
    edges: [
      { source: "lung", target: "heart" },
      { source: "chest", target: "heart", type: "curved" },
    ],
    places: {
      heart: [0, 0],
      lung: [220, 30],
      chest: [20, -140],
      far: [420, -140],
    },
    style: {
      node: { size: 20 },
      edge: { color: "#999999", width: 6 },
      edgeTypes: { curved: { curved: true } },
      states: {
        node: { selected: { borderColor: "#00a0a0", borderWidth: 6 } },
      },
    },
    selected: ["lung"],
    spotlight: "heart",
  };

  const COLUMNS = 10;
  const crowded = Array.from({ length: 50 }, (_, i) => `n${i}`);
  const crowd: Data = {
    nodes: crowded.map((id, i) => ({
      id,
      label: i % 7 === 0 ? `No ${i}` : "",
    })),
    edges: [],
    places: Object.fromEntries([
      ...crowded.map((id, i) => [
        id,
        [45 * (i % COLUMNS), -45 * Math.floor(i / COLUMNS)],
      ]),
      ["added", [700, 100]],
    ]) as Data["places"],
    style: { node: { size: 20, color: "#999999" } },
    selected: ["n24"],
  };
  const grown = {
    nodes: [...crowd.nodes, { id: "added", label: "New" }],
    edges: [{ source: "added", target: "n0" }],
  };

  const low: Data = {
    nodes: ["n0", "n1", "n24"].map((id) => ({ id, label: "" })),
    edges: [],
    places: { n0: [0, 0], n1: [150, 0], n24: [500, 0] },
    style: { node: { size: 8 } },
  };

  const STYLES: Record<string, Partial<NodeStyle>> = {
    heart: { color: "#0000d0", borderColor: "#00a000", borderWidth: 6 },
    lung: { color: "#d000d0", shape: "diamond" },
    chest: { color: "#d00000", shape: "square" },
    n0: { color: "#0000d0" },
    n12: { color: "#d00000" },
    n24: { color: "#d000d0", borderWidth: 0 },
    added: { color: "#00a0a0" },
  };

  const first = { crowd, low }[page] ?? look;
  const layout = ({ nodes }: { nodes: readonly GraphNode[] }) =>
    new Map(
      nodes.map(({ id }) => {
        const [x, y] = first.places[id];
        return [id, { x, y }] as const;
      }),
    );

  interface Picturing {
    fit(): void;
    toPng?(options?: {
      whole?: boolean;
      scale?: number;
      surface?: boolean;
    }): Promise<Blob>;
  }

  let data = $state.raw<Pick<Data, "nodes" | "edges">>(first);
  let there = $state(true);
  let graph = $state<Picturing>();

  onMount(() => void Object.assign(window, { graph }));

  // As a "save and close" button does: it asks for the picture and takes the graph away in one step
  let saved = $state("not asked");
  function saveAndClose() {
    saved = "no answer";
    void graph?.toPng?.().then(
      () => (saved = "a picture"),
      (error: Error) => (saved = error.message),
    );
    there = false;
  }

  let asked = $state(0);
  $effect(() => {
    if (page !== "early" || !graph) return;
    untrack(() => (asked += 1));
    const early = [{ scale: 1 }, { scale: 3, surface: false }].map((options) =>
      graph?.toPng?.(options),
    );
    // They are looked at later
    early.forEach((picture) => void picture?.catch(() => undefined));
    Object.assign(window, { early });
  });
</script>

<div class={["at-corner", "orange-labels", { low: page === "low" }]}>
  {#if there}
    <GraphView
      bind:this={graph}
      nodes={data.nodes}
      edges={data.edges}
      label="Picture"
      {layout}
      graphStyle={first.style}
      nodeStyle={({ id }: GraphNode) => STYLES[id]}
      selected={first.selected}
      spotlight={first.spotlight}
      controls={page === "controls"}
    />
  {/if}
</div>
<main>
  <h1>SvelteKG test site: a picture of the drawing</h1>
  <button type="button" onclick={() => (data = grown)}>Grow</button>
  <button type="button" onclick={() => (data = { nodes: [], edges: [] })}>
    Empty the data
  </button>
  <button type="button" onclick={() => (there = false)}>
    Take it off the page
  </button>
  <button type="button" onclick={saveAndClose}>Save and close</button>
  <p>Saved: <output aria-label="Saved">{saved}</output></p>
  <p>Asked: <output aria-label="Asked">{asked}</output></p>
</main>
