<!-- The drawing with what lies over it, and the buttons, which may stand in a line under it instead. -->
<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import type { Drawing } from "./drawing.ts";
  import { passFocusOn } from "./focus.js";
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
  const isOver = $derived(controls !== false && !isBelow);
  let last = untrack(() => isOver);
  $effect(() => {
    if (isOver === last) return;
    last = isOver;
    untrack(() => drawing)?.covered();
  });

  // Over the drawing or under it they are others: the one that has the focus passes it on to the same one there
  let stage = $state<HTMLElement>();
  const buttonsNow = () => [
    ...stage!
      .closest(".skg")!
      .querySelectorAll<HTMLElement>(".skg-controls > button"),
  ];
  $effect.pre(() => {
    void [isOver, isBelow];
    const view = untrack(() => stage)?.closest<HTMLElement>(".skg");
    if (!view) return;
    const at = buttonsNow().findIndex((button) => button.matches(":focus"));
    passFocusOn(view, () => buttonsNow()[at]?.focus({ preventScroll: true }));
  });
</script>

{#snippet buttons()}
  {#if isOffered}
    <GraphControls {words} {onzoom} {onwhole} />
  {/if}
{/snippet}

<div class="skg-stage" bind:this={stage}>
  {@render children()}
  {#if !isBelow}{@render buttons()}{/if}
  {@render parts?.()}
</div>
{#if isBelow}
  <!-- Outside of what lies over the drawing: they cover nothing. It is there before them, or what follows would move -->
  <div class="skg-below">{@render buttons()}</div>
{/if}
