<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // ?case=radial-room-mixed: a quarter of the neighbours is related otherwise, by an edge that does not rank, which makes one
  // column longer.
  interface Props {
    page: string;
  }
  const { page }: Props = $props();
  const isMixed = untrack(() => page.endsWith("mixed"));

  // One node with forty neighbours and two parents, synthetic data. The spec gives the element around the graph its letters
  // and the drawing its height, and counts the names that are written
  const typeOf = (i: number) =>
    !isMixed ? "is_a" : ["is_a", "part_of", "is_a", "near"][i % 4];
  const nodes: GraphNode[] = [{ id: "middle", label: "Middle" }];
  const edges: GraphEdge[] = [];
  for (let i = 0; i < 42; i += 1) {
    const id = `n${i}`;
    const isParent = i > 39;
    nodes.push({ id, label: isParent ? `Parent ${i}` : `Neighbour ${i}` });
    edges.push(
      isParent
        ? { source: "middle", target: id, type: "is_a" }
        : { source: id, target: "middle", type: typeOf(i) },
    );
  }
</script>

<main>
  <h1>SvelteKG test site: room for names</h1>
  <GraphView
    {nodes}
    {edges}
    label="Room"
    layout="radial"
    layoutOptions={{
      center: ["middle"],
      hierarchyTypes: ["is_a", "part_of"],
    }}
    controls={false}
  />
</main>
