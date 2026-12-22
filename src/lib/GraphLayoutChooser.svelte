<script lang="ts">
  import { DEFAULT_LAYOUT_MESSAGES } from "./messages.js";
  import type { GraphLayout, LayoutMessages, ResolvedLayout } from "./types.ts";

  interface Props {
    /** What is offered, in this order; the current layout belongs to it */
    layouts: readonly GraphLayout[];
    /** The current layout. The application holds it: a choice changes nothing by itself */
    layout: GraphLayout;
    /** What `auto` stands for, as `GraphView` reports it by `onlayout` */
    resolved?: ResolvedLayout | undefined;
    onchoose: (layout: GraphLayout) => void;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<LayoutMessages> | undefined;
  }
  const { layouts, layout, resolved, onchoose, messages }: Props = $props();

  const words = $derived({ ...DEFAULT_LAYOUT_MESSAGES, ...messages });
  const names = $derived({
    ...DEFAULT_LAYOUT_MESSAGES.names,
    ...messages?.names,
  });
  const nameOf = (one: GraphLayout) =>
    one === "auto" && layout === "auto" && resolved
      ? words.automatic(names[resolved], names.auto)
      : names[one];

  function choose(select: HTMLSelectElement): void {
    const wanted = layouts[select.selectedIndex];
    // Until the application takes it up
    select.value = layout;
    onchoose(wanted);
  }
</script>

<label class="skg-chooser">
  {words.label}
  <select
    class="skg-select"
    value={layout}
    onchange={({ currentTarget }) => choose(currentTarget)}
  >
    {#each layouts as one, index (index)}
      <!-- Selected in the markup too, which is what a form goes back to -->
      <option value={one} selected={one === layout}>{nameOf(one)}</option>
    {/each}
  </select>
</label>
