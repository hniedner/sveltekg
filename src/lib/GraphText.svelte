<script lang="ts">
  import { tick } from "svelte";
  import { givenOf, knownAs, type GraphData } from "./data.js";
  import { actOnce, pressedOnly } from "./press-list.js";
  import { lend, passFocusOn } from "./focus.js";
  import { seenIn, written } from "./label-text.js";
  import { isAdditive, type NodeClick } from "./pointer.js";
  import {
    graphAsText,
    writtenEntries,
    type TextEntry,
    type TextGroup,
  } from "./text.js";
  import { listKeys } from "./type-labels.js";
  import type {
    GraphEdge,
    GraphViewMessages,
    GraphNode,
    MenuPoint,
  } from "./types.ts";

  interface Props {
    data: GraphData;
    words: GraphViewMessages;
    /** The words for the types of the edges */
    edgeLabels: Readonly<Record<string, string>> | undefined;
    /** The types tell the nodes apart, so that each entry says its node's */
    typed: boolean;
    selected: readonly string[] | undefined;
    /** The ids of the chosen edges */
    selectedEdges?: readonly string[] | undefined;
    /** With it each edge has a button */
    onedgeclick?: ((edge: GraphEdge, click: NodeClick) => void) | undefined;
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
    selectedEdges,
    onedgeclick,
    onclick,
    onmenu,
    asked,
    onask,
    alone,
  }: Props = $props();

  // Not by the bundler's word for a browser, which some give to a server too, as one that runs in a worker
  const IS_SERVER = typeof document === "undefined";
  // Making very many entries stops the page
  const MOST = 10_000;
  // A server's page carries no more: with 2,000 nodes and 3,000 edges the list has 500 kB, about 40 kB compressed, a
  // little more than the data. The first picture comes some hundredths of a second later for it
  const MOST_SENT = 5_000;
  const size = $derived(data.nodes.length + data.edges.length);
  const uid = $props.id();
  // In a server's page the user may have opened it before the script was there
  const early =
    !IS_SERVER && document.getElementById(uid)?.hasAttribute("open");
  // Alone it is all there is to see. Its entries are made only while it is open
  const open = $derived(asked ?? (early || (alone && size <= MOST)));
  const isFew = $derived(IS_SERVER && size <= MOST_SENT);

  const chosen = $derived(new Set(selected));
  const chosenEdges = $derived(new Set(selectedEdges));
  const withEdges = $derived(!!onedgeclick || chosenEdges.size > 0);
  const entries = $derived(
    open || isFew ? graphAsText(data, edgeLabels, withEdges) : [],
  );
  const isChosen = (edge: GraphEdge | undefined) =>
    edge?.id !== undefined && chosenEdges.has(edge.id);
  let list = $state<HTMLElement>();
  let summary = $state<HTMLElement>();
  let last = $state<HTMLElement>();
  let box = $state<HTMLElement>();

  // So many Tab stops that there is a way past them, which is one more itself. Each edge has a link at both its ends
  const LONG = 20;
  const perNode = $derived(Number(!!onclick) + Number(!!onmenu));
  const perEdge = $derived(2 + Number(!!onedgeclick));
  const isLong = $derived(
    perEdge * data.edges.length + perNode * data.nodes.length > LONG,
  );

  // Unchecked data may have no label
  const labelOf = ({ label }: GraphNode) =>
    seenIn(label) && String(label).trim();
  const nameOf = (node: GraphNode) =>
    labelOf(node) || words.node("", node.type);

  // At the other end of an edge: as much as a drawing writes, and made once, for a node can be in the entries of thousands
  const links = $derived(
    new Map(entries.map(({ node }) => [node, written(nameOf(node))])),
  );
  const linkOf = (node: GraphNode) => links.get(node)!;

  // In its own entry
  const titleOf = (node: GraphNode) =>
    typed && givenOf(node.type)
      ? words.node(labelOf(node), node.type)
      : nameOf(node);

  const sayOf = (node: GraphNode) =>
    chosen.has(node.id) ? words.selected(titleOf(node)) : titleOf(node);

  // In words alone nothing but they says that an edge is chosen
  const otherEnd = (node: GraphNode, edge: GraphEdge | undefined) =>
    isChosen(edge) ? words.selected(linkOf(node)) : linkOf(node);

  // An entry in words alone
  const inWords = ({ node, leaving, arriving }: TextEntry) => {
    const line = (heading: string, { nodes, edges }: TextGroup) => ({
      heading,
      names: nodes.map((other, at) => otherEnd(other, edges?.[at])),
    });
    return {
      key: node.id,
      title: sayOf(node),
      lines: [
        ...leaving.map((to) => line(words.leaving(to.relation), to)),
        ...arriving.map((by) => line(words.arriving(by.relation), by)),
      ],
    };
  };
  const sent = $derived(isFew ? writtenEntries(entries, inWords) : []);

  const places = $derived(
    new Map(data.nodes.map(({ id }, index) => [id, index])),
  );
  const entryOf = (id: string) =>
    list?.children[places.get(id) ?? -1] as HTMLElement | undefined;

  function focus(entry: HTMLElement): void {
    const button = entry.querySelector<HTMLElement>(":scope > .skg-name");
    (button ?? entry).focus();
  }

  /** Moves the focus to a node's entry, to its button where it has one */
  export async function goTo(id: string): Promise<void> {
    if (!places.has(id)) return;
    onask(true);
    await tick();
    // Looked up only now: the data may have changed with the same update
    const entry = entryOf(id);
    if (entry) focus(entry);
  }

  const keysOf = listKeys();

  // Of the entries there were, from this one on: the first that is still there, or else the last before it
  function heir(before: readonly string[], at: number) {
    if (at < 0) return undefined;
    // Read once: outside of what follows it, each time asks of all the nodes whether they have changed
    const now = places;
    const isThere = (id: string) => now.has(id);
    const id =
      before.slice(at).find(isThere) ?? before.slice(0, at).findLast(isThere);
    return id === undefined ? undefined : entryOf(id);
  }

  // To no button, nor the summary, which closes the text: the next key may be on its way, and was for what is gone
  function giveOn(before: readonly string[], at: number): void {
    const entry = heir(before, at);
    // Where the text has closed by itself the list is gone too
    const left = list ?? box;
    if (entry) lend(entry);
    else if (left) lend(left);
  }

  // Before the entries change, or have a button less, with which the one that holds the focus may go
  let ids: readonly string[] = [];
  $effect.pre(() => {
    void [onclick, onmenu, onedgeclick];
    const before = ids;
    ids = entries.map(({ node }) => node.id);
    if (!list || !box) return;
    const { activeElement } = box.getRootNode() as Document | ShadowRoot;
    // While it is in its entry, which may stay without it
    const at = [...list.children].findIndex((one) =>
      one.contains(activeElement),
    );
    passFocusOn(box, () => giveOn(before, at));
  });
</script>

<!-- The button of an edge, which is called by the whole statement -->
{#snippet edgeButton(
  from: GraphNode,
  relation: string | undefined,
  to: GraphNode,
  edge: GraphEdge,
)}
  <button
    type="button"
    class="skg-actions skg-edge"
    aria-label={words.edge(
      linkOf(from),
      relation && written(relation),
      linkOf(to),
    )}
    aria-pressed={selectedEdges && isChosen(edge)}
    onclick={(event) => onedgeclick!(edge, { additive: isAdditive(event) })}
  >
    →
  </button>
{/snippet}

<!-- `from`: of the edges that leave, whose buttons stand here -->
{#snippet group(
  heading: string,
  { relation, nodes, edges }: TextGroup,
  from?: GraphNode,
)}
  <!-- By the edges where these have buttons: with one of several to the same node its button goes, and no other gets the focus -->
  {const keys = $derived(
    keysOf(nodes.map(({ id }, at) => (onedgeclick && edges?.[at].id) ?? id)),
  )}
  <li>
    <bdi>{heading}</bdi>
    <!-- Said once, when the focus comes into it, and not with each name -->
    <span role="group" aria-label={heading}>
      {#each nodes as node, index (keys[index])}
        {const edge = $derived(from && edges?.[index])}
        <button type="button" class="skg-link" onclick={() => goTo(node.id)}>
          {linkOf(node)}
        </button>
        {#if edge && onedgeclick}
          {@render edgeButton(from!, relation, node, edge)}
        {:else if isChosen(edge)}
          <!-- Beside the link, which is called by its node alone -->
          <bdi>{words.selected(linkOf(node))}</bdi>
        {/if}
      {/each}
    </span>
  </li>
{/snippet}

<details
  bind:this={box}
  id={uid}
  class={["skg-text", alone && "skg-alone"]}
  {open}
  {@attach actOnce}
  ontoggle={({ currentTarget: { open: now } }) => {
    // Told too when it opens or closes by itself
    if (now !== open) onask(now);
  }}
>
  <summary bind:this={summary}>
    {words.asText(data.nodes.length, data.edges.length)}
  </summary>
  {#if open}
    {#if isLong}
      <button type="button" class="skg-link" onclick={() => last?.focus()}>
        {words.toEnd}
      </button>
    {/if}
    <ul class="skg-list" bind:this={list} {@attach pressedOnly}>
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
              <bdi>{titleOf(node)}</bdi>
            </button>
          {:else}
            <bdi>{sayOf(node)}</bdi>
          {/if}
          {#if onmenu}
            <button
              type="button"
              class="skg-actions"
              aria-haspopup="menu"
              aria-label={words.actions(linkOf(node))}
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
              {#each leaving as to (knownAs(to.relation))}
                {@render group(words.leaving(to.relation), to, node)}
              {/each}
              {#each arriving as by (knownAs(by.relation))}
                {@render group(words.arriving(by.relation), by)}
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
    {#if isLong}
      <button
        type="button"
        class="skg-link"
        bind:this={last}
        onclick={() => summary?.focus()}
      >
        {words.toStart}
      </button>
    {/if}
  {:else if sent.length > 0}
    <!-- For who reads the page without a script, and until it is there: no button, since none would do anything. The browser
      takes the list away unseen, and makes the entries above when the text is opened -->
    <ul class="skg-list">
      {#each sent as { key, title, lines } (key)}
        <li>
          <bdi>{title}</bdi>
          {#if lines.length > 0}
            <ul>
              {#each lines as { heading, names }, index (index)}
                <li>
                  <bdi>{heading}</bdi>
                  <!-- Names have commas of their own -->
                  {#each names as name, at (at)}{at > 0 ? "; " : ""}<bdi>
                      {name}
                    </bdi>{/each}
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</details>
