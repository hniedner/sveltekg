<script lang="ts">
  import GraphMinimap from "../src/lib/GraphMinimap.svelte";
  import { setOver, type Over } from "../src/lib/over.ts";

  // As GraphView does for what lies over its drawing
  const { over }: { over: Over } = $props();
  setOver({ drawing: () => over.drawing(), words: () => over.words() });
</script>

<GraphMinimap />
