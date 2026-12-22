<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import type { Drawing } from "./drawing.ts";
  import { meant, type Meant } from "./keys.js";
  import { nearest, nextNode, type Direction } from "./layout/direction.js";
  import type { Place } from "./layout/place.ts";
  import { isStill } from "./motion.js";
  import type { Handlers } from "./pointer.ts";
  import type { GraphMessages, GraphNode } from "./types.ts";

  interface Props {
    label: string;
    words: GraphMessages;
    drawing: Drawing | undefined;
    /** Those that are drawn */
    nodes: readonly GraphNode[];
    selected: readonly string[] | undefined;
    clicks: Pick<Handlers, "click" | "dblclick">;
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
    clicks,
    onzoom,
    onwhole,
    oncurrent,
    children,
  }: Props = $props();

  // The least size of the button, and how far it reaches beyond its node, in pixels
  const LEAST = 24;
  const BEYOND = 5;

  const uid = $props.id();
  const byId = $derived(new Map(nodes.map((node) => [node.id, node])));
  let box = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();
  // The node the button is over. Kept when it is gone, until the next one is known: the focus is on the button
  let current = $state.raw<GraphNode>();
  let spot: Place | undefined;
  // The focus has been there, or a press: else it is only where the focus would arrive by now
  let visited = false;
  // The keyboard moves the focus, not the pointer
  let ring = $state(true);
  // A key is down, whose click by the browser is not one of assistive technology
  let keyed = false;

  const isFocused = () => button?.matches(":focus") ?? false;

  function arrival(): GraphNode | undefined {
    const chosen = selected?.find((id) => byId.has(id));
    if (chosen !== undefined) return byId.get(chosen);
    const { clientWidth, clientHeight } = box!;
    const middle = { x: clientWidth / 2, y: clientHeight / 2 };
    return byId.get(nearest(drawing!.spots(), middle) ?? "");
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
  }

  function put(): void {
    const at = current && drawing?.spot(current.id);
    if (!at) return;
    spot = at;
    if (button) place(button, at, drawing!.radius(current!.id));
  }

  function goTo(node: GraphNode): void {
    current = node;
    put();
    drawing!.reveal(node.id, isStill());
    oncurrent(node);
  }

  // The nodes may have changed: the button stays with its node, or goes to the one that is nearest to where it was
  function follow(): void {
    if (!current || !spot) current = arrival();
    else if (byId.has(current.id)) current = byId.get(current.id);
    else replace(byId.get(nearest(drawing!.spots(), spot) ?? ""));
    put();
  }

  function replace(node: GraphNode | undefined): void {
    if (node && isFocused()) goTo(node);
    else current = node;
    visited &&= node !== undefined;
  }

  // Untracked: the drawing may be drawn within an effect
  $effect(() => drawing?.onDrawn(() => untrack(follow)));
  // The button is there only after its node is known
  $effect(() => {
    if (button) untrack(put);
  });

  function arrive(): void {
    if (!visited) current = arrival() ?? current;
    visited = true;
    if (!current) return;
    // The pointer sees where it presses
    if (ring) goTo(current);
    else oncurrent(current);
  }

  // The node that is pressed, unless it is the current one
  function take(node: GraphNode): GraphNode | undefined {
    const other = node.id !== current?.id;
    current = node;
    visited = true;
    put();
    return other ? node : undefined;
  }

  /** The pointer is pressed on a node, or beside them */
  export function press(node: GraphNode | undefined): void {
    ring = false;
    const other = node && take(node);
    // Where the focus only arrives with the press, that tells of the node
    if (!isFocused()) button?.focus({ preventScroll: true });
    else if (other) oncurrent(other);
  }

  // The screen's y grows downwards
  const ON_SCREEN: Record<Direction, Direction> = {
    up: "down",
    down: "up",
    left: "left",
    right: "right",
  };

  function step(node: GraphNode, to: Direction): void {
    const next = nextNode(drawing!.spots(), node.id, ON_SCREEN[to]);
    const there = byId.get(next ?? "");
    if (there) goTo(there);
  }

  const click = (node: GraphNode, additive = false) =>
    clicks.click(node, { additive });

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
    zoom: (_, { steps }) => onzoom(steps),
    whole: () => onwhole(),
    click: (node, { additive }, held) => {
      if (!held) click(node, additive);
    },
    enter: (node, _, held) => {
      if (!held && !clicks.dblclick(node)) click(node);
    },
  };

  function onkeydown(event: KeyboardEvent): void {
    keyed = true;
    const what = meant(event);
    if (!what || !current) return;
    event.preventDefault();
    ring = true;
    ACTS[what.act](current, what as never, event.repeat);
  }

  function onkeyup(event: KeyboardEvent): void {
    keyed = false;
    // The browser's click of the button
    if (event.key === " ") event.preventDefault();
  }

  function onblur(): void {
    keyed = false;
    ring = true;
  }
</script>

<div
  class="skg-keys"
  role={nodes.length > 0 ? "application" : undefined}
  aria-label={nodes.length > 0 ? label : undefined}
  aria-describedby={nodes.length > 0 ? uid : undefined}
  bind:this={box}
>
  {@render children()}
  {#if nodes.length > 0}
    <p id={uid} hidden>{words.keys}</p>
    {#if current}
      <button
        type="button"
        class={["skg-current", ring && "skg-ring"]}
        aria-label={words.node(String(current.label ?? ""), current.type)}
        aria-pressed={selected?.includes(current.id)}
        bind:this={button}
        onfocus={arrive}
        {onblur}
        {onkeydown}
        {onkeyup}
        onclick={() => keyed || click(current!)}
      ></button>
    {/if}
  {/if}
</div>
