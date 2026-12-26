<script lang="ts">
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // Very many nodes, by the kind of their ids: the texts of whole numbers with the same low digits in binary, and words
  // that are as long
  const COUNT = 30_000;
  const STEP = 65_536;
  const KINDS = {
    Digits: (i: number) => String(i * STEP),
    Words: (i: number) => `n${i * STEP}`,
  };
  let nodes = $state.raw<GraphNode[]>([]);
  const show = (idOf: (i: number) => string) =>
    (nodes = Array.from({ length: COUNT }, (_, i) => ({
      id: idOf(i),
      label: "",
    })));
</script>

<main>
  <h1>SvelteKG test site: many ids</h1>
  {#each Object.entries(KINDS) as [kind, idOf] (kind)}
    <button type="button" onclick={() => show(idOf)}>{kind}</button>
  {/each}
  <button type="button" onclick={() => (nodes = [])}>None</button>
  <GraphView {nodes} edges={[]} label="Many" layout="grid" labels="off" />
</main>
