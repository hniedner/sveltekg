<script lang="ts">
  import { GraphView } from "../src/lib/index.ts";

  // An application whose predicate comes to answer with what is no answer
  const { hides }: { hides: boolean } = $props();
  const answer = $derived(hides ? "false" : true) as boolean;
</script>

<svelte:boundary>
  <GraphView
    nodes={[
      { id: "a", label: "Heart" },
      { id: "b", label: "Organ" },
    ]}
    edges={[]}
    label="Anatomy"
    showNode={() => answer}
  />
  {#snippet failed()}<p>No graph</p>{/snippet}
</svelte:boundary>
