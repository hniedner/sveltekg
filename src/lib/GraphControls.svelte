<script lang="ts">
  import type { GraphViewMessages } from "./types.ts";

  interface Props {
    words: GraphViewMessages;
    /** In a line under the drawing, not over it */
    isBelow: boolean;
    onzoom: (steps: number) => void;
    onwhole: () => void;
  }
  const { words, isBelow, onzoom, onwhole }: Props = $props();

  // Each an icon of 16 by 16, drawn with lines
  const buttons = $derived([
    { name: words.zoomIn, icon: "M8 3v10M3 8h10", act: () => onzoom(1) },
    { name: words.zoomOut, icon: "M3 8h10", act: () => onzoom(-1) },
    {
      name: words.fit,
      icon: "M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4",
      act: onwhole,
    },
  ]);
</script>

<div
  class={["skg-controls", isBelow && "skg-below"]}
  role="group"
  aria-label={words.controls}
>
  {#each buttons as { name, icon, act }, index (index)}
    <!-- Not to send a form around the graph -->
    <button
      type="button"
      class="skg-button"
      aria-label={name}
      title={name}
      onclick={act}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path d={icon} fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
    </button>
  {/each}
</div>
