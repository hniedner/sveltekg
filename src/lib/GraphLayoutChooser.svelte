<!--
@component
Chooses the layout. Its props are {@link GraphLayoutChooserProps}.
-->
<script lang="ts">
  import { DEFAULT_LAYOUT_MESSAGES, mergeMessages } from "./messages.js";
  import type { GraphLayoutChooserProps } from "./props.ts";
  import type { GraphLayout } from "./types.ts";

  const {
    layouts,
    layout,
    resolved,
    onchoose,
    messages,
  }: GraphLayoutChooserProps = $props();

  const words = $derived(mergeMessages(DEFAULT_LAYOUT_MESSAGES, messages));
  const names = $derived(
    mergeMessages(DEFAULT_LAYOUT_MESSAGES.names, messages?.names),
  );
  const nameOf = (one: GraphLayout) =>
    one === "auto" && layout === "auto" && resolved
      ? words.automatic(names[resolved], names.auto)
      : names[one];

  function choose(select: HTMLSelectElement): void {
    // Without a layout the empty option is before them
    const wanted = layouts[select.selectedIndex - (layout ? 0 : 1)];
    // Until the application takes it up
    select.value = layout ?? "";
    onchoose(wanted);
  }
</script>

<label class="skg-chooser">
  {words.label}
  <select
    class="skg-select"
    value={layout ?? ""}
    onchange={({ currentTarget }) => choose(currentTarget)}
  >
    {#if !layout}
      <!-- Else the browser would show the first as chosen, and say nothing when it is -->
      <option value="" selected disabled hidden></option>
    {/if}
    {#each layouts as one, index (index)}
      <!-- Selected in the markup too, which is what a form goes back to -->
      <option value={one} selected={one === layout}>{nameOf(one)}</option>
    {/each}
  </select>
</label>
