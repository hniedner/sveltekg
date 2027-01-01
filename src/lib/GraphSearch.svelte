<!--
@component
A field that finds nodes by their label or id, and edges by their label or type. Its props are {@link GraphSearchProps}.
-->
<script
  lang="ts"
  generics="Node extends GraphNode = GraphNode, Edge extends GraphEdge = GraphEdge"
>
  import { flushSync } from "svelte";
  import { on } from "svelte/events";
  import { pressedOnly } from "./press-list.js";
  import { Matches, type Entry, type Shown } from "./matches.js";
  import { DEFAULT_SEARCH_MESSAGES, mergeMessages } from "./messages.js";
  import { own } from "./own.js";
  import type { GraphSearchProps } from "./props.ts";
  import type { GraphEdge, GraphNode } from "./types.ts";

  const {
    nodes,
    edges,
    typeLabels,
    onchoose,
    onchooseedge,
    limit,
    switches,
    messages,
  }: GraphSearchProps<Node, Edge> = $props();

  // So many entries at a time by the keys for pages
  const PAGE = 10;

  const words = $derived(mergeMessages(DEFAULT_SEARCH_MESSAGES, messages));
  const id = $props.id();

  let query = $state("");
  let isExact = $state(false);
  let isCased = $state(false);
  // The user is asking: not after a choice, Escape or when the focus has left
  let asking = $state(false);
  // Edges nobody hears of are not searched
  const withEdges = $derived(!!edges && !!onchooseedge);
  const matches = new Matches();
  // Read anew with each letter: an application may add to a list without telling
  const found = $derived(
    matches.of(nodes, withEdges ? edges : undefined, {
      typeLabels,
      query: asking ? query : "",
      isExact: !!switches && isExact,
      isCased: !!switches && isCased,
    }),
  );
  let shown = $state.raw<Shown>({});
  const groups = $derived(matches.groups(found, limit, shown));
  const entries = $derived(groups.flatMap((group) => group.entries));
  const total = $derived(found.nodes.length + found.edges.length);
  const open = $derived(entries.length > 0);

  const said = $derived.by(() => {
    if (!asking || query.trim() === "") return "";
    if (total === 0) return withEdges ? words.noneWithEdges : words.none;
    return groups
      .map((group) =>
        group.of === "nodes"
          ? words.count(group.shown, group.total)
          : words.countEdges(group.shown, group.total),
      )
      .join(", ");
  });
  const label = $derived(withEdges ? words.labelWithEdges : words.label);

  // By its key, so that other matches leave none active
  let active = $state<string>();
  // The first that was the only match since the user has typed: Enter takes it without an arrow key, and none that comes to
  // its place
  let only = $state<string>();
  $effect.pre(() => {
    if (total === 1) only ??= entries[0]?.key;
  });
  const at = $derived(entries.findIndex(({ key }) => key === active));
  const idOf = (index: number) => `${id}-${index}`;

  let input = $state<HTMLInputElement>();
  let list = $state<HTMLElement>();
  let place = $state<HTMLElement>();
  // Svelte takes away one that is written at the edge of a block
  const SPACE = " ";
  // A browser does not turn an arrow by itself where one reads from right to left
  let arrow = $state("→");

  function ask(): void {
    asking = true;
    arrow = getComputedStyle(place!).direction === "rtl" ? "←" : "→";
    // The best matches are at the top
    if (list) list.scrollTop = 0;
    shown = {};
    active = only = undefined;
  }

  // A list that is closed stays closed
  function turnExact(to: boolean): void {
    isExact = to;
    if (asking) ask();
  }
  function turnCased(to: boolean): void {
    isCased = to;
    if (asking) ask();
  }

  // A press beside the field, as on its list, leaves the focus in it where it is there
  const isInField = () => !!input?.matches(":focus");
  function leaveFocus(event: MouseEvent): void {
    if (isInField()) event.preventDefault();
  }

  // After a press on its word the browser would give the box the focus
  const turnedByWord = (element: Element) =>
    on(element as HTMLLabelElement, "click", (event) => {
      const box = (element as HTMLLabelElement).control;
      if (event.target === box || !isInField()) return;
      event.preventDefault();
      box?.click();
    });

  // Enter in the search sends no form, on a switch either
  function sendNone(event: KeyboardEvent): void {
    if (event.key === "Enter") event.preventDefault();
  }

  // What Enter takes where none is marked
  function sole(): Entry | undefined {
    if (active !== undefined || total !== 1) return undefined;
    return entries.find(({ key }) => only === undefined || key === only);
  }

  const optionAt = (index: number) =>
    list?.querySelectorAll("[role=option]")[index];

  function mark(index: number): void {
    active = entries[index].key;
    // What is there stays, also when the other kind comes with data that are on their way
    // The same is not said again, for each time all entries are made anew
    if (groups.some((group) => shown[group.of] !== group.shown))
      shown = Object.fromEntries(
        groups.map((group) => [group.of, group.shown]),
      );
    optionAt(index)?.scrollIntoView({ block: "nearest" });
  }

  // Data that come may put the marked one out of sight, where Enter would choose what nobody sees. It is brought back, unless
  // the user had scrolled it away. By the list alone: the page may have been moved too
  function placeOfMarked() {
    const marked = list?.querySelector("[aria-selected=true]");
    if (!list || !marked) return undefined;
    const [seen, its] = [list, marked].map((it) => it.getBoundingClientRect());
    return {
      above: its.top - seen.top,
      below: its.bottom - seen.bottom,
      // By its middle: of a sliver one cannot say what it is
      isSeen:
        Math.abs(its.top + its.bottom - seen.top - seen.bottom) < seen.height,
    };
  }
  let wasSeen = false;
  $effect.pre(() => {
    void entries;
    wasSeen = !!placeOfMarked()?.isSeen;
  });
  $effect(() => {
    void entries;
    const place = placeOfMarked();
    if (!wasSeen || !place) return;
    const { above, below } = place;
    // One that is higher than the list by its start
    list!.scrollTop +=
      Math.min(0, Math.max(above, below)) + Math.max(0, Math.min(above, below));
  });

  // The first that comes stands where the entry was, and is active
  function showMore(entry: Entry & { kind: "more" }): void {
    const { of, count } = entry;
    const now = groups.find((group) => group.of === of)!.shown;
    const index = entries.indexOf(entry);
    shown = { ...shown, [of]: now + count };
    // Until then none is, or the list would follow the entry to its new end
    active = undefined;
    flushSync();
    mark(index);
  }

  function tell(entry: Entry & { kind: "node" | "edge" }): void {
    query = entry.title;
    asking = false;
    if (entry.kind === "node") onchoose(own<Node>(entry.node));
    else onchooseedge?.(own<Edge>(entry.edge));
  }

  function choose(entry: Entry | undefined): void {
    if (entry?.kind === "more") showMore(entry);
    else if (entry) tell(entry);
  }

  function move(step: 1 | -1): void {
    if (!open) return ask();
    const from = at < 0 && step < 0 ? 0 : at;
    mark((from + step + entries.length) % entries.length);
  }

  // No further than to the ends
  function leap(step: number): void {
    mark(Math.min(entries.length - 1, Math.max(0, at + step)));
  }

  function leave(): void {
    if (open) asking = false;
    else query = "";
  }

  const acts: Readonly<Record<string, () => void>> = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    PageDown: () => leap(PAGE),
    PageUp: () => leap(-PAGE),
    Enter: () => choose(entries[at] ?? sole()),
    Escape: leave,
  };

  // For an option, which has no keys of its own: they are the field's, which keeps the focus. The second click of two is
  // for what the first one was for, and not for what has come to its place
  const pressed = (act: () => void) => (element: Element) =>
    on(element as HTMLElement, "click", ({ detail }) => {
      if (detail < 2) act();
    });

  // A key of the browser's own shortcuts, as to select or to go to the start
  const isShortcut = (event: KeyboardEvent) =>
    event.shiftKey || event.ctrlKey || event.metaKey || event.altKey;
  // A key by which a text is composed, as in Japanese. Safari ends the composition before it tells of the last of them,
  // by this code alone
  const composes = (event: KeyboardEvent) =>
    event.isComposing || event.keyCode === 229;
  const isTheirs = (event: KeyboardEvent) =>
    isShortcut(event) || composes(event);
  const isHeld = ({ key, repeat }: KeyboardEvent) => key === "Enter" && repeat;
  // An empty field leaves Escape to what the search stands in, as a dialog, and one without a list the pages to the page
  const isIdle = ({ key }: KeyboardEvent) =>
    key === "Escape" ? query === "" : key.startsWith("Page") && !open;

  function onkeydown(event: KeyboardEvent): void {
    if (isTheirs(event) || isIdle(event)) return;
    if (!Object.hasOwn(acts, event.key)) return;
    event.preventDefault();
    // Held, it is still for what it was pressed for
    if (!isHeld(event)) acts[event.key]();
  }
</script>

{#snippet option(entry: Entry, index: number)}
  <li
    id={idOf(index)}
    class={["skg-option", index === at && "skg-active"]}
    role="option"
    aria-selected={index === at}
    {@attach pressed(() => choose(entry))}
  >
    <!-- Each by itself: a character in a name may turn how what follows is read -->
    {#if entry.kind === "more"}
      {words.more(entry.count)}
    {:else}
      {#each entry.parts as part, place (place)}
        {#if place > 0}{SPACE}<span aria-hidden="true">{arrow}</span>{/if}
        <bdi>{part}</bdi>
      {/each}
      {#each entry.beside as text, place (place)}
        <small>(<bdi>{text}</bdi>)</small>
      {/each}
    {/if}
  </li>
{/snippet}

{#snippet turning(
  word: string,
  isOn: () => boolean,
  turn: (to: boolean) => void,
)}
  <label {@attach turnedByWord} class="skg-switch">
    <input type="checkbox" bind:checked={isOn, turn} onkeydown={sendNone} />
    {word}
  </label>
{/snippet}

<div class="skg-search">
  <label for={id}>{label}</label>
  <div bind:this={place} class="skg-search-field">
    <input
      bind:this={input}
      {id}
      class="skg-input"
      type="text"
      role="combobox"
      autocomplete="off"
      spellcheck="false"
      autocapitalize={switches ? "none" : undefined}
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={open ? `${id}-list` : undefined}
      aria-activedescendant={at < 0 ? undefined : idOf(at)}
      bind:value={query}
      oninput={ask}
      onblur={() => (asking = false)}
      {onkeydown}
    />
    {#if switches}
      <!-- As in the list below, a press leaves the focus in the field -->
      <div class="skg-switches" role="presentation" onmousedown={leaveFocus}>
        {@render turning(words.exact, () => isExact, turnExact)}
        {@render turning(words.caseSensitive, () => isCased, turnCased)}
      </div>
    {/if}
    <!-- A press on it leaves the focus in the field, and so the list open -->
    <div
      class="skg-found"
      role="presentation"
      onmousedown={(event) => event.preventDefault()}
    >
      <!-- There before its words: a screen reader tells what comes into it -->
      <div class="skg-said" role="status">{said}</div>
      {#if open}
        <div
          bind:this={list}
          {@attach pressedOnly}
          id="{id}-list"
          class="skg-options"
          role="listbox"
          aria-label={label}
          tabindex="-1"
        >
          {#each groups as { of, entries: own, from } (of)}
            <ul
              class="skg-matches"
              role={withEdges ? "group" : "presentation"}
              aria-labelledby={withEdges ? `${id}-${of}` : undefined}
            >
              {#if withEdges}
                <li id="{id}-{of}" class="skg-kind" role="presentation">
                  {words[of]}
                </li>
              {/if}
              {#each own as entry, index (entry.key)}
                {@render option(entry, from + index)}
              {/each}
            </ul>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</div>
