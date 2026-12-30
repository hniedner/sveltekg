<script lang="ts">
  import { tick, untrack, type Snippet } from "svelte";
  import type { Drawing } from "./drawing.ts";
  import { isWithin } from "./in-view.js";
  import { meant, type Meant } from "./keys.js";
  import { nearest, nextNode, ON_SCREEN } from "./layout/direction.js";
  import type { Direction } from "./layout/direction.ts";
  import type { Place } from "./layout/place.ts";
  import { knowHeights } from "./own-height.js";
  import type { Handlers } from "./pointer.ts";
  import type { GraphViewMessages, GraphNode, MenuPoint } from "./types.ts";

  interface Props {
    label: string;
    words: GraphViewMessages;
    drawing: Drawing | undefined;
    /** Those that are drawn */
    nodes: readonly GraphNode[];
    selected: readonly string[] | undefined;
    /** The nodes are not shown while they are on their way, nor does the button go with them */
    arranging: boolean;
    /** Whether the view jumps, by now */
    isStill: () => boolean;
    clicks: Pick<Handlers, "click" | "dblclick">;
    onmenu: ((node: GraphNode, at: MenuPoint) => void) | undefined;
    onzoom: (steps: number) => void;
    onwhole: () => void;
    oncurrent: (node: GraphNode) => void;
    /** The drawing's element, as large as this one */
    children: Snippet;
  }
  const {
    label,
    words,
    drawing,
    nodes,
    selected,
    arranging,
    isStill,
    clicks,
    onmenu,
    onzoom,
    onwhole,
    oncurrent,
    children,
  }: Props = $props();

  // The least size of the button, and how far it reaches beyond its node, in pixels
  const LEAST = 24;
  const BEYOND = 5;

  const uid = $props.id();
  // Until the drawing is there no key does anything
  const isUsable = $derived(drawing !== undefined && nodes.length > 0);
  const byId = $derived(new Map(nodes.map((node) => [node.id, node])));
  let box = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();
  // The node the button is over. Kept when it is gone, until the next one is known: the focus is on the button
  let current = $state.raw<GraphNode>();
  // As it is by now. The button names none that is gone: where the browser has taken the drawing away the next one is not
  // known for long
  const named = $derived(current && byId.get(current.id));
  let spot: Place | undefined;
  // The focus has been there, or a press: else it is only where the focus would arrive by now
  let visited = false;
  // The keyboard moves the focus, not the pointer
  let ring = $state(true);
  let focused = $state(false);
  // It has come while nothing was to be seen, and arrives when the graph is there
  let due = $state(false);
  // Enter or Space is down, for which the browser clicks the button: no click of assistive technology
  let keyed = false;
  // The node the button was over when the focus left with the window or for a menu, after which the button gets it back
  let left: string | undefined;
  // Until when the page scrolls to the button, in the time of `performance.now()`: a glide of the view takes 500 ms
  let until = 0;
  // Sooner nobody answers to what they see or hear, in milliseconds
  const SOON = 500;
  // Until when a key is not meant for this node: the one that had the focus has just gone
  let taken = 0;
  const isMeant = () => performance.now() >= taken;
  const hold = () => (taken = performance.now() + SOON);
  // It has gone while the focus was elsewhere, as in its menu or in a dialog
  let isMissed = false;
  function holdMissed(): void {
    if (isMissed) hold();
    isMissed = false;
  }

  const isFocused = () => button?.matches(":focus") ?? false;

  // Any text may be an id, an empty one too
  const nodeOf = (id: string | undefined) =>
    id === undefined ? undefined : byId.get(id);

  // Of those that the drawing has and the application still does: for a moment they may differ
  function nearestTo(to: Place): GraphNode | undefined {
    // Read once: outside of what follows it, each time asks of all the nodes whether they have changed
    const now = byId;
    const known = [...drawing!.spots()].filter(([id]) => now.has(id));
    return nodeOf(nearest(new Map(known), to));
  }

  function arrival(): GraphNode | undefined {
    const now = byId;
    const chosen = selected?.find((id) => now.has(id));
    if (chosen !== undefined) return now.get(chosen);
    const { clientWidth, clientHeight } = box!;
    return nearestTo({ x: clientWidth / 2, y: clientHeight / 2 });
  }

  // Its middle over the node's, or at the edge that is nearest to it
  function place(element: HTMLElement, { x, y }: Place, radius: number): void {
    const { clientWidth, clientHeight } = box!;
    const size = Math.max(LEAST, 2 * (radius + BEYOND));
    const within = (value: number, side: number) =>
      `${Math.min(Math.max(value, 0), side) - size / 2}px`;
    element.style.width = element.style.height = `${size}px`;
    element.style.left = within(x, clientWidth);
    element.style.top = within(y, clientHeight);
    if (performance.now() < until)
      element.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function put(): void {
    const at = current && drawing?.spot(current.id);
    if (!at) return;
    spot = at;
    if (button) place(button, at, drawing!.radius(current!.id));
  }

  // As the keyboard does: the page scrolls to the node too, where the drawing is only partly in the window
  function show(node: GraphNode): void {
    until = performance.now() + 600;
    goTo(node);
  }

  function goTo(node: GraphNode): void {
    current = node;
    put();
    drawing!.reveal(node.id, isStill());
    oncurrent(node);
  }

  // The nodes may have changed: the button stays with its node, or goes to the one that is nearest to where it was
  function follow(): void {
    if (byId.size === 0) {
      current = undefined;
      visited = focused = due = false;
    } else if (!current) current = arrival();
    else if (byId.has(current.id)) current = byId.get(current.id);
    else replace();
    if (!arranging) put();
  }

  // Without another node the button waits where it is
  function replace(): void {
    const node = spot ? nearestTo(spot) : arrival();
    if (node && isFocused()) {
      hold();
      goTo(node);
    } else {
      isMissed = visited;
      current = node ?? current;
    }
  }

  // Untracked: the drawing may be drawn within an effect
  $effect(() => drawing?.onDrawn(() => untrack(follow)));
  // The button is there only after its node is known
  $effect(() => {
    if (button && !arranging) untrack(put);
  });
  $effect(() => {
    if (due && !arranging) untrack(arrive);
  });

  // Where the ring is, its node has its label
  $effect(() => drawing?.current(focused && ring ? current?.id : undefined));

  function onfocus({ relatedTarget }: FocusEvent): void {
    focused = true;
    holdMissed();
    const before = left;
    left = undefined;
    if (before !== undefined && (!relatedTarget || isMenu(relatedTarget)))
      back(before);
    else {
      // From another element, by the keyboard: a press has forgotten what was left
      ring ||= before !== undefined;
      arriveOrWait();
    }
  }

  // The node may have given way meanwhile
  function back(before: string): void {
    if (before !== current?.id) arriveOrWait();
  }

  function arriveOrWait(): void {
    if (arranging) due = true;
    else arrive();
  }

  function arrive(): void {
    due = false;
    if (!visited) current = arrival() ?? current;
    visited = true;
    // It may be gone, and the next one not known where nothing is drawn
    if (!named) return;
    // The pointer sees where it presses
    if (ring) show(named);
    else oncurrent(named);
  }

  // The node that is pressed, unless it is the current one
  function take(node: GraphNode): GraphNode | undefined {
    const other = node.id !== current?.id;
    current = node;
    visited = true;
    isMissed = false;
    taken = 0;
    put();
    return other ? node : undefined;
  }

  /** The pointer is pressed on a node, or beside them */
  export function press(node: GraphNode | undefined): void {
    ring = false;
    left = undefined;
    const other = node && take(node);
    // Where the focus only arrives with the press, that tells of the node
    if (!isFocused()) button?.focus({ preventScroll: true });
    else if (other) oncurrent(other);
  }

  function step(node: GraphNode, to: Direction): void {
    const spots = drawing!.spots();
    const there = nodeOf(nextNode(spots, node.id, ON_SCREEN[to]));
    if (!there) return;
    taken = 0;
    show(there);
  }

  // On the node as the application has it by now, and not on one that is gone, whose place the drawing still holds
  const click = ({ id }: GraphNode, additive = false) => {
    const node = byId.get(id);
    if (node && isMeant()) clicks.click(node, { additive });
  };

  // A key has asked for the menu, for which many browsers send an event as well
  let told = false;

  // At the node, over which the button is
  function menu({ id }: GraphNode): void {
    const { x, y, width, height } = button!.getBoundingClientRect();
    const node = byId.get(id);
    if (node && isMeant())
      onmenu?.(node, { x: x + width / 2, y: y + height / 2 });
  }

  function oncontextmenu(event: MouseEvent): void {
    if (!onmenu || !current) return;
    event.preventDefault();
    // Without a key it is assistive technology that asks
    if (!told && !arranging) menu(current);
    told = false;
  }

  // About the middle of the view, by which the current node may leave it. Where the user has left it behind, it stays there
  async function zoom({ id }: GraphNode, steps: number): Promise<void> {
    const isKept = isWithin(drawing?.spot(id), box!);
    onzoom(steps);
    await tick();
    if (isKept && !arranging) drawing?.reveal(id, isStill());
  }

  // A key that is held clicks once
  const ACTS: {
    [Act in Meant["act"]]: (
      node: GraphNode,
      what: Extract<Meant, { act: Act }>,
      held: boolean,
    ) => void;
  } = {
    go: (node, { to }) => step(node, to),
    pan: (_, { x, y }) => drawing!.pan(x, y, isStill()),
    zoom: (node, { steps }) => void zoom(node, steps),
    whole: () => onwhole(),
    click: (node, { additive }, held) => {
      if (!held) click(node, additive);
    },
    menu: (node, _, held) => {
      told = true;
      if (!held) menu(node);
    },
    enter: ({ id }, _, held) => {
      const node = held || !isMeant() ? undefined : byId.get(id);
      if (node && !clicks.dblclick(node, { additive: false })) click(node);
    },
  };

  // What is done while the graph is out of sight too: the others act on a node or from where the view is
  const UNSEEN: ReadonlySet<Meant["act"]> = new Set(["zoom", "whole"]);

  function act(node: GraphNode, what: Meant, held: boolean): void {
    if (!arranging || UNSEEN.has(what.act))
      ACTS[what.act](node, what as never, held);
  }

  // The keys for a menu are the browser's where the application has none
  function wanted(event: KeyboardEvent): Meant | undefined {
    const what = meant(event);
    return what?.act === "menu" && !onmenu ? undefined : what;
  }

  function onkeydown(event: KeyboardEvent): void {
    keyed ||= event.key === "Enter" || event.key === " ";
    const what = wanted(event);
    told = false;
    if (!what || !current) return;
    event.preventDefault();
    ring = true;
    act(current, what, event.repeat);
  }

  function onkeyup(event: KeyboardEvent): void {
    keyed = false;
    // The browser's click of the button
    if (event.key === " ") event.preventDefault();
  }

  const isMenu = (target: EventTarget | null) =>
    (target as Element | null)?.closest("[role=menu]") != null;

  // The focus that goes there will be back
  function isBack(to: EventTarget | null): boolean {
    const { activeElement } = button!.getRootNode() as Document;
    return activeElement === button || isMenu(to);
  }

  function onblur({ relatedTarget }: FocusEvent): void {
    // Where it has yet to arrive it has left no node
    left = !due && isBack(relatedTarget) ? current?.id : undefined;
    keyed = focused = due = told = false;
    if (left !== undefined) return;
    ring = true;
  }
</script>

<div
  class="skg-keys"
  role={isUsable ? "application" : undefined}
  aria-label={isUsable ? label : undefined}
  aria-describedby={isUsable ? uid : undefined}
  bind:this={box}
  {@attach knowHeights}
>
  {@render children()}
  {#if isUsable}
    <p id={uid} hidden>{words.keys} {onmenu && words.menuKeys}</p>
    {#if current}
      <button
        type="button"
        class={["skg-current", ring && "skg-ring"]}
        aria-label={named
          ? words.node(String(named.label ?? ""), named.type)
          : label}
        aria-pressed={named && selected?.includes(named.id)}
        bind:this={button}
        {onfocus}
        {onblur}
        {onkeydown}
        {onkeyup}
        {oncontextmenu}
        onclick={() => keyed || click(current!)}
      ></button>
    {/if}
  {/if}
</div>
