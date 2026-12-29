<script lang="ts">
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  const { nodes, edges }: { nodes: GraphNode[]; edges: GraphEdge[] } = $props();
  let graph = $state<{ relayout(): void }>();
  let waiting: ReturnType<typeof setTimeout> | undefined;

  // Not for each size on the way: once none has come for a while
  function relayoutAtRest() {
    clearTimeout(waiting);
    waiting = setTimeout(() => graph?.relayout(), 300);
  }

  // A menu that opens tells of it by the same event
  function hearText({ target }: Event) {
    if (target instanceof HTMLDetailsElement) relayoutAtRest();
  }

  function hearSize(pane: HTMLElement) {
    let last = "";
    const observer = new ResizeObserver(() => {
      const size = `${pane.clientWidth} x ${pane.clientHeight}`;
      // A pane that is hidden has no size, and mostly the same as before when it is shown again
      if (pane.clientWidth === 0 || size === last) return;
      if (last) relayoutAtRest();
      last = size;
    });
    observer.observe(pane);
    return () => {
      observer.disconnect();
      clearTimeout(waiting);
    };
  }
</script>

<!-- "Graph as text", opened or closed, changes the drawing's height and not the pane's -->
<div class="pane" {@attach hearSize} ontogglecapture={hearText}>
  <GraphView
    bind:this={graph}
    {nodes}
    {edges}
    label="Anatomy"
    layout="radial"
  />
</div>
