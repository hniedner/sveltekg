<script lang="ts">
  import { onMount, untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The pages about a layout that settles before the eyes, synthetic data: a tree large enough to take many frames.
  // ?case=settle-tree shows it, settle-pulse changes a style with every frame, settle-grow can add to it, settle-grown has the added nodes from the start,
  // settle-keys selects one node, which the focus then arrives at, settle-many has more than a thousand, settle-shared shares the gestures with the page. A few
  // nodes have a colour and a size of their own, by which the browser specs find them; no node has a label.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = {
    n0: "#d00000",
    n150: "#0000d0",
    n220: "#00a000",
    n299: "#d000d0",
    added: "#00a0a0",
  };
  const node = (id: string): GraphNode => ({ id, label: "" });
  const link = (source: string, target: string): GraphEdge => ({
    source,
    target,
  });
  // Each node but the first under one of an earlier third
  const size = page === "settle-many" ? 1001 : 300;
  const tree = Array.from({ length: size }, (_, i) => `n${i}`);
  const first = {
    nodes: tree.map(node),
    edges: tree.slice(1).map((id, i) => link(id, `n${Math.floor(i / 3)}`)),
  };
  const more = ["added", ...Array.from({ length: 40 }, (_, i) => `more${i}`)];
  const grown = {
    nodes: [...first.nodes, ...more.map(node)],
    edges: [...first.edges, ...more.map((id) => link(id, "n220"))],
  };

  let data = $state.raw(page === "settle-grown" ? grown : first);
  let graph = $state<{ fit(): void; flyTo(id: string): void }>();
  // For the specs about the picture of the drawing
  onMount(() => void Object.assign(window, { graph }));
  // The buttons over the drawing have words of this page, none like its own button's
  const words = { zoomIn: "Closer", fit: "All of it" };

  let width = $state(1);
  if (page === "settle-pulse") {
    const pulse = () => {
      width = width === 1 ? 2 : 1;
      requestAnimationFrame(pulse);
    };
    pulse();
  }
</script>

<main>
  <h1>SvelteKG test site: settling</h1>
  <button type="button" onclick={() => (data = grown)}>Add nodes</button>
  <button type="button" onclick={() => graph?.fit()}>Show it whole</button>
  <button type="button" onclick={() => graph?.flyTo("n220")}>
    Fly to n220
  </button>
  <GraphView
    bind:this={graph}
    nodes={data.nodes}
    edges={data.edges}
    label="Settling"
    messages={words}
    selected={page === "settle-keys" ? ["n220"] : undefined}
    layout="force"
    gestures={page === "settle-shared" ? "shared" : undefined}
    graphStyle={{ node: { size: 2 }, edge: { color: "#cccccc", width } }}
    nodeStyle={({ id }: GraphNode) =>
      id in COLOURS ? { color: COLOURS[id], size: 9 } : undefined}
  />
</main>
