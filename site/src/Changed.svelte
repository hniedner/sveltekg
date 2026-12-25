<script lang="ts">
  import {
    GraphLegend,
    GraphMenu,
    GraphSearch,
    type GraphLegendEntry,
    type GraphNode,
    type MenuPoint,
  } from "@coding_doc/sveltekg";

  // The lists of an application, into which something comes at the very moment of the user's press: before what is pressed,
  // so that it stands where the pointer is
  const { page }: { page: string } = $props();
  const [, moment] = $derived(page.split("-"));

  let isChanged = $state(false);
  const chosen = $state<string[]>([]);
  let at = $state<MenuPoint>();
  const among = (...names: string[]) =>
    names.filter((name) => isChanged || !name.includes("New"));

  $effect(() => {
    const change = ({ target }: Event) => {
      const isEntry = (target as Element).closest(
        "[role=menuitem], [role=option], [aria-pressed]",
      );
      if (isEntry) isChanged = true;
    };
    window.addEventListener(moment, change, true);
    return () => window.removeEventListener(moment, change, true);
  });
</script>

<main>
  <h1>SvelteKG test site: lists that change</h1>
  <button type="button" onclick={() => (at = { x: 300, y: 40 })}>Menu</button>
  <GraphMenu
    {at}
    label="Heart"
    items={among("Open", "New: delete", "Rename").map((label) => ({
      label,
      onselect: () => void chosen.push(label),
    }))}
    onclose={() => (at = undefined)}
  />
  <GraphSearch
    nodes={among("Heart (New)", "Heart valve").map((label) => ({
      id: label,
      label,
    }))}
    onchoose={({ label }: GraphNode) => void chosen.push(label)}
  />
  <GraphLegend
    nodeTypes={among("New type", "organ")}
    ontoggle={({ type }: GraphLegendEntry) => void chosen.push(type)}
  />
  <output>{isChanged ? "changed" : "as it was"}: {chosen.join(", ")}</output>
</main>
