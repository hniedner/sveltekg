<!-- The drawing with what lies over it, and the buttons, which may stand in a line under it instead. -->
<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import type { Drawing } from "./drawing.ts";
  import GraphControls from "./GraphControls.svelte";
  import type { GraphViewMessages } from "./types.ts";

  interface Props {
    words: GraphViewMessages;
    /** As the application gives it */
    controls: unknown;
    drawing: Drawing | undefined;
    onzoom: (steps: number) => void;
    onwhole: () => void;
    /** The drawing */
    children: Snippet;
    /** What the application puts over the drawing */
    parts: Snippet | undefined;
  }
  const { words, controls, drawing, onzoom, onwhole, children, parts }: Props =
    $props();

  // Known once the script is there: what is offered before, as from a server, nobody would hear
  let isThere = $state(false);
  onMount(() => {
    isThere = true;
  });
  // Only `false` takes them away
  const isOffered = $derived(isThere && controls !== false);
  const isBelow = $derived(controls === "below");

  // The names are chosen for what lies over the drawing, of whose change the drawing does not hear by itself
  let last = untrack(() => isBelow);
  $effect(() => {
    if (isBelow === last) return;
    last = isBelow;
    untrack(() => drawing)?.covered();
  });
</script>

{#snippet buttons()}
  {#if isOffered}
    <GraphControls {words} {isBelow} {onzoom} {onwhole} />
  {/if}
{/snippet}

<div class="skg-stage">
  {@render children()}
  {#if !isBelow}{@render buttons()}{/if}
  {@render parts?.()}
</div>
<!-- Outside of what lies over the drawing: they cover nothing -->
{#if isBelow}{@render buttons()}{/if}
