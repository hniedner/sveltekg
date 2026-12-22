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

  // The entry's button where it has one
  const reached = (entry: Element) =>
    (entry.querySelector(":scope > button") ?? entry) as HTMLElement;

  /** Moves the focus to a node's entry */
  export async function goTo(id: string): Promise<void> {
    const at = data.nodes.findIndex((node) => node.id === id);
    if (at < 0) return;
    onopen(true);
    await tick();
    if (list) reached(list.children[at]).focus();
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
  ontoggle={({ currentTarget }) => onopen(currentTarget.open)}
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
