<script lang="ts">
  import { findNodes } from "./find.js";
  import { DEFAULT_SEARCH_MESSAGES } from "./messages.js";
  import type { GraphNode, SearchMessages } from "./types.ts";

  interface Props {
    nodes: readonly GraphNode[];
    /** Hears of the application's own node. What follows, as to select it and to fly to it, is the application's */
    onchoose: (node: GraphNode) => void;
    /** How many matches are shown at most, 10 by default */
    limit?: number | undefined;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<SearchMessages> | undefined;
  }
  const { nodes, onchoose, limit, messages }: Props = $props();

  const words = $derived({ ...DEFAULT_SEARCH_MESSAGES, ...messages });
  const id = $props.id();

  let query = $state("");
  // The user is asking: not after a choice, Escape or when the focus has left
  let asking = $state(false);
  const found = $derived(findNodes(nodes, asking ? query : "", limit));
  const open = $derived(found.matches.length > 0);
  const said = $derived.by(() => {
    if (!asking || query.trim() === "") return "";
    return open ? words.count(found.matches.length, found.total) : words.none;
  });

  // The node itself, so that other matches leave none active
  let active = $state.raw<GraphNode>();
  const at = $derived(active ? found.matches.indexOf(active) : -1);
  const idOf = (index: number) => `${id}-${index}`;

  const ambiguous = ({ label }: GraphNode) =>
    found.matches.filter((one) => one.label === label).length > 1;

  function ask(): void {
    asking = true;
    active = undefined;
  }

  function choose(node: GraphNode | undefined): void {
    if (!node) return;
    query = node.label || node.id;
    asking = false;
    onchoose(node);
  }

  function move(step: 1 | -1): void {
    if (!open) return ask();
    const { matches } = found;
    const from = at < 0 && step < 0 ? 0 : at;
    active = matches[(from + step + matches.length) % matches.length];
    document
      .getElementById(idOf(matches.indexOf(active)))
      ?.scrollIntoView({ block: "nearest" });
  }

  function leave(): void {
    if (open) asking = false;
    else query = "";
  }

  const keys: Readonly<Record<string, () => void>> = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Enter: () =>
      choose(found.matches[at] ?? (found.total === 1 && found.matches[0])),
    Escape: leave,
  };

  function onkeydown(event: KeyboardEvent): void {
    // While a text is composed, as in Japanese, the keys are the input method's
    if (event.isComposing || !Object.hasOwn(keys, event.key)) return;
    // An empty field leaves Escape to what the search stands in, as a dialog
    if (event.key === "Escape" && query === "") return;
    event.preventDefault();
    keys[event.key]();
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
    {#if open}
      <ul
        id="{id}-list"
        class="skg-options"
        role="listbox"
        aria-label={words.label}
      >
        {#each found.matches as node, index (index)}
          <!-- The keys are the field's, which keeps the focus -->
          <!-- svelte-ignore a11y_click_events_have_key_events -->
          <li
            id={idOf(index)}
            class={["skg-option", index === at && "skg-active"]}
            role="option"
            aria-selected={index === at}
            onpointerdown={(event) => event.preventDefault()}
            onmousedown={(event) => event.preventDefault()}
            onclick={() => choose(node)}
          >
            {node.label || node.id}
            {#if node.label && ambiguous(node)}<small>({node.id})</small>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  <span class="skg-said" role="status">{said}</span>
</div>
