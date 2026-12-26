<script lang="ts">
  // The tabs pattern of the ARIA Authoring Practices, selected as the focus comes to them. Each panel can have the focus,
  // to be scrolled by keys, and holds "Copy", what came of it, and the code: each token is text in a span with its class.
  // A hidden panel holds plain text, for spans by the thousand slow the page
  import { tick } from "svelte";

  interface Tab {
    readonly id: string;
    readonly label: string;
    readonly tokens: readonly (readonly [string, string?])[];
  }

  // `labelledby`: the id of the visible heading that names the tab list
  const { labelledby, tabs }: { labelledby: string; tabs: readonly Tab[] } =
    $props();

  let selected = $state(0);
  const buttons: HTMLButtonElement[] = [];

  const textOf = ({ tokens }: Tab) => tokens.map(([text]) => text).join("");

  // By panel. All are emptied and drawn before a result comes, so that a second "Copied" is told again
  const statuses: Record<string, string> = $state({});
  let timer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => () => clearTimeout(timer));

  async function copy(tab: Tab): Promise<void> {
    clearTimeout(timer);
    for (const id of Object.keys(statuses)) statuses[id] = "";
    const text = textOf(tab);
    await tick();
    let said = "Copied";
    try {
      // Without a secure address there is no clipboard, which throws too
      await navigator.clipboard.writeText(text);
    } catch {
      said = "Copy failed: the browser refused the clipboard";
    }
    // A press made while this one waited may have armed the timer meanwhile
    clearTimeout(timer);
    statuses[tab.id] = said;
    timer = setTimeout(() => (statuses[tab.id] = ""), 3000);
  }

  function onkeydown(event: KeyboardEvent): void {
    // A key held with a modifier is the browser's or the system's (Alt+Left goes back)
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = tabs.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: selected === last ? 0 : selected + 1,
      ArrowLeft: selected === 0 ? last : selected - 1,
      Home: 0,
      End: last,
    };
    // Own keys only: an inherited name such as "toString" is no move
    if (!Object.hasOwn(moves, event.key)) return;
    const next = moves[event.key] ?? 0;
    event.preventDefault();
    selected = next;
    buttons[next]?.focus();
  }
</script>

<div class="tablist" role="tablist" aria-labelledby={labelledby}>
  {#each tabs as tab, i (tab.id)}
    <button
      bind:this={buttons[i]}
      id="tab-{tab.id}"
      type="button"
      role="tab"
      aria-selected={i === selected}
      aria-controls="panel-{tab.id}"
      tabindex={i === selected ? 0 : -1}
      onclick={() => (selected = i)}
      {onkeydown}
    >
      {tab.label}
    </button>
  {/each}
</div>
{#each tabs as tab, i (tab.id)}
  <div
    class="tabpanel"
    id="panel-{tab.id}"
    role="tabpanel"
    aria-labelledby="tab-{tab.id}"
    tabindex="0"
    hidden={i !== selected}
  >
    <div class="copy code">
      <button type="button" onclick={() => copy(tab)}>Copy</button>
      <span role="status">{statuses[tab.id] ?? ""}</span>
    </div>
    <!-- No space between the tags: Prettier breaks lines inside a tag only, where they are not text -->
    <pre
      class="code">{#if i === selected}{#each tab.tokens as [text, name], t (t)}{#if name}<span
              class={name}>{text}</span
            >{:else}{text}{/if}{/each}{:else}{textOf(tab)}{/if}</pre>
  </div>
{/each}
