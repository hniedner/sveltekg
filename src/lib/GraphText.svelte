<script lang="ts">
  import { tick } from "svelte";
  import type { GraphData } from "./data.ts";
  import { isAdditive, type NodeClick } from "./pointer.js";
  import { graphAsText } from "./text.js";
  import type { GraphMessages, GraphNode } from "./types.ts";

  interface Props {
    data: GraphData;
    words: GraphMessages;
    selected: readonly string[] | undefined;
    /** Without it a node's name is plain text */
    onclick: ((node: GraphNode, click: NodeClick) => void) | undefined;
    /** Its entries are made only while it is open */
    open: boolean;
    onopen: (open: boolean) => void;
  }
  const { data, words, selected, onclick, open, onopen }: Props = $props();

  const entries = $derived(open ? graphAsText(data) : []);
  const chosen = $derived(new Set(selected));
  let list = $state<HTMLElement>();

  // Unchecked data may have no label
  const nameOf = ({ label, type }: GraphNode) =>
    String(label ?? "").trim() || words.node("", type);

  const indexOf = (id: string) =>
    data.nodes.findIndex((node) => node.id === id);

  const entryOf = (id: string) =>
    list?.children[indexOf(id)] as HTMLElement | undefined;

  function focus(entry: HTMLElement): void {
    const button = entry.querySelector<HTMLElement>(":scope > button");
    (button ?? entry).focus();
  }

  /** Moves the focus to a node's entry, to its button where it has one */
  export async function goTo(id: string): Promise<void> {
    if (indexOf(id) < 0) return;
    onopen(true);
    await tick();
    // Looked up only now: the data may have changed with the same update
    const entry = entryOf(id);
    if (entry) focus(entry);
  }
</script>

{#snippet group(heading: string, nodes: readonly GraphNode[])}
  <li>
    <span>{heading}</span>
    {#each nodes as node, index (index)}
      {@const name = nameOf(node)}
      <button
        type="button"
        class="skg-link"
        aria-label={`${heading} ${name}`}
        onclick={() => goTo(node.id)}
      >
        {name}
      </button>
    {/each}
  </li>
{/snippet}

<details
  class="skg-text"
  {open}
  ontoggle={({ currentTarget: { open: now } }) => {
    // Told too when it opens or closes by itself
    if (now !== open) onopen(now);
  }}
>
  <summary>{words.asText(data.nodes.length, data.edges.length)}</summary>
  {#if open}
    <ul bind:this={list}>
      {#each entries as { node, leaving, arriving } (node.id)}
        <li class="skg-item" tabindex="-1">
          {#if onclick}
            <button
              type="button"
              class="skg-name"
              aria-pressed={selected && chosen.has(node.id)}
              onclick={(event) =>
                onclick(node, { additive: isAdditive(event) })}
            >
              {nameOf(node)}
            </button>
          {:else}
            {nameOf(node)}
          {/if}
          {#if leaving.length + arriving.length > 0}
            <ul>
              {#each leaving as { relation, nodes } (relation)}
                {@render group(words.leaving(relation), nodes)}
              {/each}
              {#each arriving as { relation, nodes } (relation)}
                {@render group(words.arriving(relation), nodes)}
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</details>
