<script lang="ts">
  import { untrack } from "svelte";
  import type { Methods } from "./drawn-graph.ts";
  import { GraphView, type GraphNode } from "../src/lib/index.ts";
  import Elsewhere from "./Elsewhere.svelte";
  import MapHost from "./MapHost.svelte";

  // An application that takes a graph off the page, in each of the ways it can, and that may ask it for a picture from
  // an effect of its own in that very step
  const {
    nodes,
    way = "if",
    from,
    hidden = false,
    asks = (view) => {
      const picture = view.toPng();
      // As the test leaves the page nobody waits for it
      picture.catch(() => {});
      answers.push(picture);
    },
  }: {
    nodes: GraphNode[];
    way?: "if" | "each" | "key" | "page";
    from?: "effect.pre" | "effect" | "cleanup";
    hidden?: boolean;
    /** What the effect of its own does with the graph */
    asks?: (view: Methods) => void;
  } = $props();

  const answers: Promise<Blob>[] = [];
  let shown = $state(true);
  let turn = $state(0);
  let items = $state.raw([1, 2]);
  let round = $state(0);
  const pages = [MapHost, Elsewhere] as const;
  let Page = $state.raw<(typeof pages)[number]>(pages[0]);
  let view = $state<Methods>();
  const views = $state<Record<number, Methods>>({});
  let page = $state.raw<unknown>();

  /** The graph that leaves; of the list, its first */
  export const graph = (): Methods =>
    way === "each"
      ? views[1]
      : way === "page"
        ? (page as { graph(): Methods }).graph()
        : view!;
  /** The graph of the list that stays */
  export const other = (): Methods => views[2];

  // Kept as it was, so that it can still be asked once it has gone
  let held: Methods | undefined;
  export function leave(): void {
    held = graph();
    if (way === "if") shown = false;
    else if (way === "each") items = [2];
    else if (way === "key") round += 1;
    // As a router does: another component in the same place
    else Page = pages[1];
  }

  /** The graph stays, and the effect below runs again */
  export function change(): void {
    held = graph();
    turn += 1;
  }

  /** What the effect below has asked for */
  export const asked = (): Promise<Blob>[] => answers;
  const askHeld = () => untrack(() => asks(held!));

  $effect.pre(() => {
    if (from === "effect.pre" && !shown) askHeld();
  });
  $effect(() => {
    if (from === "effect" && !shown) askHeld();
    void turn;
    if (from === "cleanup" && shown)
      return () => {
        if (held) askHeld();
      };
  });
</script>

{#if way === "if"}
  <div {hidden}>
    {#if shown}
      <GraphView bind:this={view} {nodes} edges={[]} label="Anatomy" />
    {/if}
  </div>
{:else if way === "each"}
  {#each items as item (item)}
    <GraphView
      bind:this={views[item]}
      {nodes}
      edges={[]}
      label="Anatomy {item}"
    />
  {/each}
{:else if way === "key"}
  {#key round}
    <GraphView bind:this={view} {nodes} edges={[]} label="Anatomy" />
  {/key}
{:else}
  <Page bind:this={page} {nodes} />
{/if}
