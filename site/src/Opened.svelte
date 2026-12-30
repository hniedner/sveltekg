<script lang="ts">
  import { onMount } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // One node with eight neighbours, synthetic data. The page calls window.openNode(index) for one of them, as an
  // application does that adds what belongs to a node once it is pressed: nine more nodes come, and the view goes to them.
  const HOUSES = "otter heron badger lynx gecko marmot ibis tapir".split(" ");
  const KINDS = "Red Tiny Lazy Loud Swift Shy Bold Grey Wild".split(" ");
  const house = (kind: string, i: number): GraphNode => ({
    id: `f${i}`,
    label: `House of ${kind}s ${i}`,
  });
  let nodes = $state.raw<GraphNode[]>([
    { id: "zoo", label: "Zoo of Umberland" },
    ...HOUSES.map(house),
  ]);
  let edges = $state.raw<GraphEdge[]>(
    HOUSES.map((_, i) => ({ source: `f${i}`, target: "zoo" })),
  );
  let graph = $state<{ fitNodes(ids: readonly string[]): void }>();

  function open(at: number): void {
    const more = KINDS.map((kind, i) => ({
      id: `a${i}`,
      label: `${kind} ${HOUSES[at]} ${i}`,
    }));
    nodes = [...nodes, ...more];
    edges = [
      ...edges,
      ...more.map(({ id }) => ({ source: id, target: `f${at}` })),
    ];
    graph?.fitNodes([`f${at}`, "zoo", ...more.map(({ id }) => id)]);
  }
  onMount(() => void Object.assign(window, { openNode: open }));
</script>

<main>
  <h1>SvelteKG test site: a node is opened</h1>
  <GraphView bind:this={graph} {nodes} {edges} label="Zoo" layout="radial" />
</main>
