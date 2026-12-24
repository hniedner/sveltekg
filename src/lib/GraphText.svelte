<script lang="ts">
  import { tick } from "svelte";
  import type { GraphData } from "./data.ts";
  import { passFocusOn } from "./focus.js";
  import { isAdditive, type NodeClick } from "./pointer.js";
  import { graphAsText } from "./text.js";
  import type { GraphViewMessages, GraphNode, MenuPoint } from "./types.ts";

  interface Props {
    data: GraphData;
    words: GraphViewMessages;
    /** The words for the types of the edges */
    edgeLabels: Readonly<Record<string, string>> | undefined;
    /** The types tell the nodes apart, so that each entry says its node's */
    typed: boolean;
    selected: readonly string[] | undefined;
    /** Without it a node's name is plain text */
    onclick: ((node: GraphNode, click: NodeClick) => void) | undefined;
    /** With it an entry has a button for the node's menu */
    onmenu: ((node: GraphNode, at: MenuPoint) => void) | undefined;
    /** Whether it is to be open; undefined until the user or `goTo` has said */
    asked: boolean | undefined;
    onask: (open: boolean) => void;
    /** There is no drawing beside it */
    alone: boolean;
  }
  const {
    data,
    words,
    edgeLabels,
    typed,
    selected,
    onclick,
    onmenu,
    asked,
    onask,
    alone,
  }: Props = $props();

  // Making very many entries stops the page
  const MOST = 10_000;
  // Alone it is all there is to see. Its entries are made only while it is open
  const open = $derived(
    asked ?? (alone && data.nodes.length + data.edges.length <= MOST),
  );

  const entries = $derived(open ? graphAsText(data, edgeLabels) : []);
  const chosen = $derived(new Set(selected));
  let list = $state<HTMLElement>();
  let summary = $state<HTMLElement>();

  // Unchecked data may have no label
  const labelOf = ({ label }: GraphNode) => String(label ?? "").trim();
  const nameOf = (node: GraphNode) =>
    labelOf(node) || words.node("", node.type);

  // In its own entry
  const titleOf = (node: GraphNode) =>
    typed && node.type ? words.node(labelOf(node), node.type) : nameOf(node);

  const indexOf = (id: string) =>
    data.nodes.findIndex((node) => node.id === id);

  const entryOf = (id: string) =>
    list?.children[indexOf(id)] as HTMLElement | undefined;

  function focus(entry: HTMLElement): void {
    const button = entry.querySelector<HTMLElement>(":scope > .skg-name");
    (button ?? entry).focus();
  }

  /** Moves the focus to a node's entry, to its button where it has one */
  export async function goTo(id: string): Promise<void> {
    if (indexOf(id) < 0) return;
    onask(true);
    await tick();
    // Looked up only now: the data may have changed with the same update
    const entry = entryOf(id);
    if (entry) focus(entry);
  }

  // Of the entries there were, from this one on: the first that is still there, or else the last before it
  function heir(before: readonly string[], at: number) {
    const isThere = (id: string) => indexOf(id) >= 0;
    const id =
      before.slice(at).find(isThere) ?? before.slice(0, at).findLast(isThere);
    return id === undefined ? undefined : entryOf(id);
  }

  // Before the entries change, with which the one that holds the focus may go
  let ids: readonly string[] = [];
  $effect.pre(() => {
    const before = ids;
    ids = entries.map(({ node }) => node.id);
    if (!list) return;
    const all = [...list.children];
    passFocusOn(list, (from) => {
      const entry = heir(
        before,
        all.findIndex((one) => one.contains(from)),
      );
      if (entry) focus(entry);
      else summary?.focus();
    });
  });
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
    if (now !== open) onask(now);
  }}
>
  <summary bind:this={summary}>
    {words.asText(data.nodes.length, data.edges.length)}
  </summary>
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
              {titleOf(node)}
            </button>
          {:else}
            {chosen.has(node.id)
              ? words.selected(titleOf(node))
              : titleOf(node)}
          {/if}
          {#if onmenu}
            <button
              type="button"
              class="skg-actions"
              aria-haspopup="menu"
              aria-label={words.actions(nameOf(node))}
              onclick={({ currentTarget }) => {
                const { left, bottom } = currentTarget.getBoundingClientRect();
                onmenu(node, { x: left, y: bottom });
              }}
            >
              …
            </button>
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
