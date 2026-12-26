<!--
@component
Chooses the layout. Its props are {@link GraphLayoutChooserProps}.
-->
<script lang="ts">
  import { untrack } from "svelte";
  import { isShort, listOf, quiet } from "./data.js";
  import { DEFAULT_LAYOUT_MESSAGES, mergeMessages } from "./messages.js";
  import type { GraphLayoutChooserProps } from "./props.ts";
  import type { GraphLayout } from "./types.ts";

  const {
    layouts: given,
    layout: current,
    resolved: active,
    onchoose,
    messages,
  }: GraphLayoutChooserProps = $props();
  const isName = (one: unknown) => typeof one === "string" && isShort(one);
  const layouts = $derived((listOf(given) ?? []).filter(isName));
  const layout = $derived(isName(current) ? current : undefined);
  const resolved = $derived(isName(active) ? active : undefined);

  const words = $derived(mergeMessages(DEFAULT_LAYOUT_MESSAGES, messages));
  const names = $derived(
    mergeMessages(
      DEFAULT_LAYOUT_MESSAGES.names,
      quiet(() => messages?.names),
    ),
  );
  const nameOf = (one: GraphLayout) =>
    one === "auto" && layout === "auto" && resolved
      ? words.automatic(names[resolved], names.auto)
      : names[one];

  let select = $state<HTMLSelectElement>();

  // Not by a `value` in the markup, for which Svelte has a part that nothing else needs. Without a layout the empty
  // option is before the others
  function show(): void {
    if (select) select.selectedIndex = layout ? layouts.indexOf(layout) : 0;
  }
  // Also when others are offered: once the user has chosen, the browser no longer follows the markup. Not when the same
  // are handed in anew, which may be between a choice and the browser's word of it
  const offered = $derived([layout, ...layouts].join(" "));
  $effect(() => {
    if (offered) untrack(show);
  });

  function choose({ selectedIndex }: HTMLSelectElement): void {
    const wanted = layouts[selectedIndex - (layout ? 0 : 1)];
    // Until the application takes it up
    show();
    onchoose(wanted);
  }
</script>

<label class="skg-chooser">
  {words.label}
  <select
    class="skg-select"
    bind:this={select}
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
