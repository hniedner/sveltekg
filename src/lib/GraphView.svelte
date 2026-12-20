<script lang="ts">
  import type { GraphEdge, GraphNode } from "./types.ts";

  interface Props {
    nodes: readonly GraphNode[];
    edges: readonly GraphEdge[];
    /** The accessible name of the graph */
    label: string;
    /** Shown in place of the graph when there is no node */
    emptyMessage?: string;
  }

  const {
    nodes,
    edges,
    label,
    emptyMessage = "No graph to show",
  }: Props = $props();
</script>

<!-- The scaffold's placeholder: the drawing arrives with the engine. Until then the graph is its summary in text. -->
<div class="skg" role="group" aria-label={label}>
  {#if nodes.length === 0}
    <p class="skg-empty">{emptyMessage}</p>
  {:else}
    <p class="skg-summary">{nodes.length} nodes, {edges.length} edges</p>
  {/if}
</div>
