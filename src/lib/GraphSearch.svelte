<!--
@component
A field that finds nodes by their label or id. Its props are {@link GraphSearchProps}.
-->
<script lang="ts" generics="Node extends GraphNode = GraphNode">
  import { on } from "svelte/events";
  import { usableData } from "./data.js";
  import { matchesIn } from "./find.js";
  import { pressedOnly } from "./press-list.js";
  import { kept, looksOf, seenIn } from "./label-text.js";
  import { DEFAULT_SEARCH_MESSAGES, mergeMessages } from "./messages.js";
  import { own } from "./own.js";
  import type { GraphSearchProps } from "./props.ts";
  import { listKeys } from "./type-labels.js";
  import type { GraphNode } from "./types.ts";

  const { nodes, onchoose, limit, messages }: GraphSearchProps<Node> = $props();

  const words = $derived(mergeMessages(DEFAULT_SEARCH_MESSAGES, messages));
  const id = $props.id();

  let query = $state("");
  // The user is asking: not after a choice, Escape or when the focus has left
  let asking = $state(false);
  // Those that a graph of them draws
  const known = $derived(usableData(nodes, []).nodes);
  const found = $derived(matchesIn(known, asking ? query : "", limit));
  // By the node, for a match that is pressed is the one that is chosen, also where another comes before it meanwhile
  const keysOf = listKeys();
  const keys = $derived(keysOf(found.matches.map((node) => node.id)));
  const open = $derived(found.matches.length > 0);
  const said = $derived.by(() => {
    if (!asking || query.trim() === "") return "";
    return found.total > 0
      ? words.count(found.matches.length, found.total)
      : words.none;
  });

  // The node, so that other matches leave none active. The application may hand it in as another object
  let active = $state.raw<GraphNode>();
  // The first that was the only match since the user has typed: Enter takes it without an arrow key, and none that comes to
  // its place
  let only = $state<string>();
  $effect.pre(() => {
    if (found.total === 1) only ??= found.matches[0]?.id;
  });
  const at = $derived(found.matches.findIndex(({ id }) => id === active?.id));
  const textOfId = (node: GraphNode) => kept(String(node.id));
  const idOf = (index: number) => `${id}-${index}`;

  // Those that look like another one have their ids beside them
  const looks = $derived(found.matches.map(({ label }) => looksOf(label)));
  const isAmbiguous = (index: number) =>
    looks.indexOf(looks[index]) !== index ||
    looks.includes(looks[index], index + 1);

  let list = $state<HTMLElement>();

  function ask(): void {
    asking = true;
    // The best matches are at the top
    if (list) list.scrollTop = 0;
    active = only = undefined;
  }

  // What Enter takes where none is marked
  function sole(): GraphNode | undefined {
    if (active || found.total !== 1) return undefined;
    return found.matches.find(({ id }) => id === (only ?? id));
  }

  function choose(node: GraphNode | undefined): void {
    if (!node) return;
    query = seenIn(node.label) ? node.label : textOfId(node);
    asking = false;
    onchoose(own<Node>(node));
  }

  function move(step: 1 | -1): void {
    if (!open) return ask();
    const { matches } = found;
    const from = at < 0 && step < 0 ? 0 : at;
    active = matches[(from + step + matches.length) % matches.length];
    list?.children[matches.indexOf(active)].scrollIntoView({
      block: "nearest",
    });
  }

  function leave(): void {
    if (open) asking = false;
    else query = "";
  }

  const acts: Readonly<Record<string, () => void>> = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Enter: () => choose(found.matches[at] ?? sole()),
    Escape: leave,
  };

  // For an option, which has no keys of its own: they are the field's, which keeps the focus
  const pressed = (act: () => void) => (element: Element) =>
    on(element, "click", act);

  // A key of the browser's own shortcuts, as to select or to go to the start
  const isShortcut = (event: KeyboardEvent) =>
    event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
  // A key by which a text is composed, as in Japanese. Safari ends the composition before it tells of the last of them,
  // by this code alone
  const composes = (event: KeyboardEvent) =>
    event.isComposing || event.keyCode === 229;
  const isTheirs = (event: KeyboardEvent) =>
    isShortcut(event) || composes(event);

  function onkeydown(event: KeyboardEvent): void {
    if (isTheirs(event)) return;
    if (!Object.hasOwn(acts, event.key)) return;
    // An empty field leaves Escape to what the search stands in, as a dialog
    if (event.key === "Escape" && query === "") return;
    event.preventDefault();
    acts[event.key]();
  }
</script>

<div class="skg-search">
  <label for={id}>{words.label}</label>
  <div class="skg-search-field">
    <input
      {id}
      class="skg-input"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={open ? `${id}-list` : undefined}
      aria-activedescendant={at < 0 ? undefined : idOf(at)}
      bind:value={query}
      oninput={ask}
      onblur={() => (asking = false)}
      {onkeydown}
    />
    <!-- A press on it leaves the focus in the field, and so the list open -->
    <div
      class="skg-found"
      role="presentation"
      onmousedown={(event) => event.preventDefault()}
    >
      <!-- There before its words: a screen reader tells what comes into it -->
      <div class="skg-said" role="status">{said}</div>
      {#if open}
        <ul
          bind:this={list}
          {@attach pressedOnly}
          id="{id}-list"
          class="skg-options"
          role="listbox"
          aria-label={words.label}
          tabindex="-1"
        >
          {#each found.matches as node, index (keys[index])}
            <li
              id={idOf(index)}
              class={["skg-option", index === at && "skg-active"]}
              role="option"
              aria-selected={index === at}
              {@attach pressed(() => choose(node))}
            >
              <!-- Each by itself: a character in a name may turn how what follows is read -->
              {#if seenIn(node.label)}
                <bdi>{node.label}</bdi>
                {#if isAmbiguous(index)}<small>
                    (<bdi>{textOfId(node)}</bdi>)
                  </small>{/if}
              {:else}
                <bdi>{textOfId(node)}</bdi>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</div>
