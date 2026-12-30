<!--
@component
A menu for a node, an edge or the background. Its props are {@link GraphMenuProps}.
-->
<script lang="ts">
  import { flushSync, untrack } from "svelte";
  import { isShort, listOf, textIn } from "./data.js";
  import { isFocusLost, lend } from "./focus.js";
  import { kept } from "./label-text.js";
  import { placeIn } from "./menu-place.js";
  import type { GraphMenuProps } from "./props.ts";
  import { pressedOnly } from "./press-list.js";
  import { listKeys, timesIn } from "./type-labels.js";
  import type { GraphMenuItem, MenuPoint } from "./types.ts";

  const { at, items: given, label, onclose }: GraphMenuProps = $props();
  const items = $derived((listOf(given) ?? []).filter(Boolean));

  // Props that are spread all count as changed when one does: only another point opens it anew
  const point = $derived(at);
  let menu = $state<HTMLElement>();

  const all = () =>
    [...menu!.querySelectorAll("[role=menuitem]")] as HTMLElement[];

  // What has the focus, in a shadow root too
  function focused(): Element | null {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement)
      element = element.shadowRoot.activeElement;
    return element;
  }

  // To what had it before, without a scroll, unless the application has it elsewhere by now. A press that closes the menu
  // takes it once more after this, where it is on something that has no focus of its own
  function giveBack(
    element: HTMLElement,
    opener: Element | null,
    view: HTMLElement | null | undefined,
  ): void {
    if (!isFocusLost() && !element.contains(focused())) return;
    const focus = () => {
      if (opener?.isConnected !== false)
        (opener as HTMLElement | null)?.focus({ preventScroll: true });
      else if (view) lend(view);
    };
    focus();
    setTimeout(() => {
      if (isFocusLost()) focus();
    });
  }

  function place(element: HTMLElement, { x, y }: MenuPoint): void {
    const { style } = element;
    // Where it has room for its whole width
    style.left = style.top = "0";
    const { clientWidth, clientHeight } = document.documentElement;
    style.left = `${placeIn(x, element.offsetWidth, clientWidth)}px`;
    style.top = `${placeIn(y, element.offsetHeight, clientHeight)}px`;
  }

  const STAY = { preventScroll: true };
  const enter = () => (all()[0] ?? menu!).focus(STAY);

  $effect(() => {
    if (!menu || !point) return;
    const element = menu;
    const opener = focused();
    // Where the node may go while its menu is open, and its button with it
    const view = opener?.closest<HTMLElement>(".skg");
    // In the browser's top layer nothing around it can cut it off
    element.showPopover();
    // Also where that is done already: until now it had no size
    untrack(() => place(element, point));
    enter();
    const { scrollX, scrollY } = window;
    const isOutside = (event: Event) => !event.composedPath().includes(element);
    const press = (event: Event) => {
      if (isOutside(event)) onclose();
    };
    // Of the page, one that was on its way when the menu opened has moved nothing since
    const scroll = (event: Event) => {
      const isMoved = window.scrollX !== scrollX || window.scrollY !== scrollY;
      if (event.target === document ? isMoved : isOutside(event)) onclose();
    };
    const resize = () => onclose();
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", resize);
      giveBack(element, opener, view);
    };
  });

  // By their labels, for the item that is pressed or has the focus is the one that is chosen, also where the items change
  // meanwhile, in place too
  // Two that are too long to be told apart count as one label
  const labels = $derived(
    items.map(({ label }) => (isShort(label) ? label : kept(label))),
  );
  const keysOf = listKeys();
  // Of several with one label none can be told from the others: they are others when there are more or fewer of them
  const keys = $derived.by(() => {
    const times = timesIn(labels);
    return keysOf(labels).map((key, i) => `${times[i]} ${key}`);
  });

  // What had the focus before they changed: a browser takes it from an element that is moved
  let held: Element | null = null;
  $effect.pre(() => {
    void keys;
    held = focused();
  });
  $effect(() => {
    void keys;
    if (!menu || !point) return;
    place(menu, point);
    // Where its item is gone, no other gets it, which the next key might choose
    if (isFocusLost()) (all().find((one) => one === held) ?? menu).focus(STAY);
  });

  function choose(item: GraphMenuItem): void {
    if (item.disabled) return;
    onclose();
    // The focus is back first: what is chosen may take it elsewhere, as to a dialog
    flushSync();
    item.onselect();
  }

  function focus(index: number): void {
    const list = all();
    list.at(index % list.length)?.focus();
  }
  const current = () => all().indexOf(focused() as HTMLElement);

  const KEYS: Readonly<Record<string, () => void>> = {
    ArrowDown: () => focus(current() + 1),
    ArrowUp: () => focus(current() < 1 ? -1 : current() - 1),
    Home: () => focus(0),
    End: () => focus(-1),
    Escape: () => onclose(),
    Tab: () => onclose(),
    // Not left to the browser, which would press what has the focus by then
    Enter: () => press(),
    " ": () => press(),
  };

  // The key that has chosen goes on, while it is held, on what has the focus by then, and would press that
  function keepHeld(event: KeyboardEvent): void {
    if (event.repeat) event.preventDefault();
    else window.removeEventListener("keydown", keepHeld, true);
  }

  function press(): void {
    const item = items[current()] as GraphMenuItem | undefined;
    if (!item) return;
    window.addEventListener("keydown", keepHeld, true);
    choose(item);
  }

  // Since it has opened the menu
  const isHeld = ({ key, repeat }: KeyboardEvent) =>
    repeat && (key === "Enter" || key === " ");

  const isShortcut = (event: KeyboardEvent) =>
    event.ctrlKey || event.metaKey || event.altKey;

  // To the next item that begins with it
  function type(letter: string): void {
    const wanted = letter.toLowerCase();
    const from = current() + 1;
    const order = [...items.keys()].map((i) => (from + i) % items.length);
    const found = order.find((i) =>
      String(items[i].label).trim().toLowerCase().startsWith(wanted),
    );
    if (found !== undefined) focus(found);
  }

  function onkeydown(event: KeyboardEvent): void {
    if (isShortcut(event)) return;
    if (Object.hasOwn(KEYS, event.key)) {
      event.preventDefault();
      if (!isHeld(event)) KEYS[event.key]();
    } else if (event.key.length === 1) type(event.key);
  }
</script>

{#if at}
  <div
    bind:this={menu}
    {@attach pressedOnly}
    popover="manual"
    class="skg-menu"
    role="menu"
    tabindex="-1"
    aria-label={textIn(label)}
    {onkeydown}
    oncontextmenu={(event) => event.preventDefault()}
  >
    {#each items as item, index (keys[index])}
      <button
        type="button"
        class={["skg-menu-item", item.disabled && "skg-disabled"]}
        role="menuitem"
        tabindex="-1"
        aria-disabled={item.disabled ? true : undefined}
        onclick={() => choose(item)}
      >
        {item.label}
      </button>
    {/each}
  </div>
{/if}
