<!-- @component The graph, drawn and as text. Its props are {@link GraphViewProps}; [the guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#methods) has its methods. -->
<script
  lang="ts"
  generics="Node extends GraphNode = GraphNode, Edge extends GraphEdge = GraphEdge"
>
  import { untrack } from "svelte";
  import { keysIn, knownAs, textIn, usableData } from "./data.js";
  import { passFocusOn } from "./focus.js";
  import GraphControls from "./GraphControls.svelte";
  import GraphKeys from "./GraphKeys.svelte";
  import GraphNotices from "./GraphNotices.svelte";
  import GraphText from "./GraphText.svelte";
  import type { Positions } from "./layout/positions.ts";
  import { teller } from "./issues.js";
  import { labelWayOf } from "./label-way.js";
  import { follow } from "./layout/settle.js";
  import { menuOf, type Menus } from "./menu-press.js";
  import { prefersStill } from "./motion.js";
  import { setOver } from "./over.js";
  import { forOwn, own } from "./own.js";
  import { PicturesAsked } from "./pictures-asked.svelte.js";
  import { handlersOf, Pointer } from "./pointer.js";
  import { isOne, laidBy, present, type Shown, type Wish } from "./present.js";
  import { optionsOf, start, untracked, type Stage } from "./stage.js";
  import { marksOf } from "./states.js";
  import { hasDashes, resolveStyles } from "./style.js";
  import { areTyped, typeLabelsOf, viewWords } from "./type-labels.js";
  import type { GraphViewProps } from "./props.ts";
  import type { GraphEdge, GraphNode, PictureOptions } from "./types.ts";
  import { hiddenTypes, issuesOf, noneOf, visibleData } from "./visible.js";
  import { webGL2 } from "./webgl.js";
  import { Wishes } from "./wishes.js";

  // Defaults are given where a value is read: given here, all props go through a part of Svelte that nothing else needs
  const {
    nodes,
    edges,
    label: name,
    layout,
    labels,
    layoutOptions,
    onlayout,
    graphStyle,
    typeLabels,
    nodeStyle,
    edgeStyle,
    ondataissue,
    selected,
    spotlight,
    pointedNode,
    showNode,
    showEdge,
    hidden,
    draggable,
    gestures,
    controls,
    onnodeclick,
    onnodedblclick,
    onbackgroundclick,
    onnodecontextmenu,
    onedgecontextmenu,
    onbackgroundcontextmenu,
    oncurrent,
    onnodepoint,
    messages,
    children,
  }: GraphViewProps<Node, Edge> = $props();

  // Each on its own first: props that are spread all count as changed when one of them is, and only a derived value
  // that stays the same stops there
  const label = $derived(textIn(name) ?? "");
  const sameNodes = $derived(nodes);
  const sameEdges = $derived(edges);
  const data = $derived(usableData(sameNodes, sameEdges));
  const sameShowNode = $derived(showNode);
  const sameShowEdge = $derived(showEdge);
  const hides = $derived.by(hiddenTypes(() => hidden));
  const visible = $derived(
    visibleData(data, forOwn(sameShowNode), forOwn(sameShowEdge), hides),
  );
  const sameGraphStyle = $derived(graphStyle);
  const sameTypeLabels = $derived(typeLabels);
  const words = $derived(viewWords(messages, sameTypeLabels));
  const sameNodeStyle = $derived(nodeStyle);
  const sameEdgeStyle = $derived(edgeStyle);
  const styles = $derived(
    resolveStyles(visible, {
      graphStyle: sameGraphStyle,
      typeLabels: sameTypeLabels,
      nodeStyle: forOwn(sameNodeStyle),
      edgeStyle: forOwn(sameEdgeStyle),
      all: data,
    }),
  );
  const chosen = $derived(keysIn(selected));
  const sameOptions = $derived(layoutOptions);
  const options = $derived(optionsOf(sameOptions));
  const givenLayout = $derived(layout ?? "auto");
  const sameLayout = $derived(untracked(own(givenLayout)));
  // Known once the script is there: what is offered before, as from a server, nobody would hear
  let container = $state<HTMLElement>();
  let keys = $state<{ press(node: GraphNode | undefined): void }>();
  // The drawing and where its nodes stand, once the library is loaded
  let stage = $state.raw<Stage>();
  // What the methods below ask for; the effect that draws does it, with the data and options as they are by then
  // Another object each time and no count: at the end of an effect that would be read as it was before the step
  let asked = $state.raw({});
  const wake = () => untrack(() => (asked = {}));
  const wishes = new Wishes();
  // No drawing at all, or one the browser has taken away for now
  let without = $state<"unsupported" | "failed">();
  // The browser draws without a graphics card: each picture takes long
  let slow = $state(false);
  const isStill = () => slow || prefersStill();
  let lost = $state(false);
  // What the user or `flyTo` has asked for. Kept here, where it outlasts data that are gone for a moment
  let textAsked = $state<boolean>();
  let text = $state<{ goTo(id: string): Promise<void> }>();
  let view = $state<HTMLElement>();
  const none = $derived(noneOf(data, visible));
  const notice = $derived(none || (without ?? (lost && "lost")));
  let shown: Shown | undefined;
  // The nodes are still on their way, which a user who prefers reduced motion is told instead of shown
  let moving = $state.raw<Positions["moving"]>();
  // A layout of the application's own has yet to answer
  let awaited = $state<Positions["awaited"]>();
  const settling = $derived((moving ?? awaited) !== undefined && !lost);
  let still = $state(false);
  const arranging = $derived(
    settling && (awaited ? awaited === "anew" : still),
  );
  let resolved = $state<ReturnType<typeof laidBy>>();

  // Untracked: an application may call the methods from an effect of its own
  function ask(more: Partial<Wish>): void {
    wishes.ask(more);
    wake();
  }

  /** Lays the graph out anew and shows it whole */
  export function relayout(): void {
    ask({ anew: true, zoom: 0, to: undefined });
  }

  /** Shows the whole graph */
  export function fit(): void {
    ask({ whole: true, zoom: 0, to: undefined });
  }

  const zoomBy = (steps: number) => ask({ zoom: wishes.zoom + steps });

  /** Moves the view one step closer, down to a twentieth of the graph, or in a large one until neighbours are far apart */
  export function zoomIn(): void {
    zoomBy(1);
  }

  /** Moves the view one step further away, until the graph takes a quarter of it */
  export function zoomOut(): void {
    zoomBy(-1);
  }

  /**
   * Moves the view to a node, or where there is no drawing the focus to its entry in the text. An id that is unknown or
   * hidden moves nothing
   */
  export function flyTo(id: string): void {
    ask({ to: knownAs(id) });
  }

  /**
   * Moves the view so that these nodes are in it with room for their names, no closer than to one node, and keeps them there
   * until the user moves it or the graph gets other nodes or edges: then call it again. Where all are to have their names,
   * pass the ids as `selected` too. Ids that are unknown or hidden by then are passed over; without any other it moves
   * nothing, nor where there is no drawing. All nodes are the whole graph
   */
  export function fitNodes(ids: readonly string[]): void {
    ask({ to: keysIn(ids) ?? [], zoom: 0 });
  }

  /**
   * A PNG picture of the drawing as it is by then, or of the whole graph. Asked for while the drawing is loading, or while
   * the nodes are on their way out of sight, it comes with the end of that. Where there can be none the promise is
   * rejected, with an Error that says why
   */
  export function toPng(options?: PictureOptions): Promise<Blob> {
    return pictures.ask(options);
  }

  const clicks = handlersOf(() => ({
    onnodeclick: forOwn(onnodeclick),
    onnodedblclick: forOwn(onnodedblclick),
    onbackgroundclick,
  }));
  const pointer = new Pointer(clicks);

  const menus = $derived<Menus>({
    node: forOwn(onnodecontextmenu),
    edge: forOwn(onedgecontextmenu),
    background: onbackgroundcontextmenu,
  });

  // Draws into the element; returns what ends that
  function begin(element: HTMLElement): () => void {
    wishes.begin();
    const end = start(element, pointer, {
      press: (node) => keys?.press(node),
      menu: (under) => menuOf(under, menus),
      dashed: () => hasDashes(styles),
      lost: (now) => (lost = now),
      answered: wake,
      seen: (isOther) => wishes.seen(isOther) && wake(),
      ready: (now) => (stage = now),
      failed: () => (without = "failed"),
    });
    return () => {
      end();
      stage = shown = moving = awaited = undefined;
      lost = false;
    };
  }

  $effect(() => {
    if (!container) return;
    const given = webGL2();
    slow = given === "slow";
    if (given !== "none") return begin(container);
    without = "unsupported";
  });

  const tell = teller(() => own(ondataissue));

  // Before the effect below: the first picture has them that way
  $effect(() => stage?.drawing.setLabels(labelWayOf(labels)));

  $effect(() => {
    void asked;
    // A drawing that is taken away measures nothing: what changes meanwhile is drawn when it is back
    if (!stage || lost) return;
    const { drawing, positions } = stage;
    const view = {
      data,
      visible,
      layout: sameLayout,
      layoutOptions: options,
      styles,
    };
    still = isStill();
    // Taken before: what is drawn may have the application ask for more, which is for the next time
    const now = { ...wishes.take(), still: untrack(() => still) };
    shown = present(drawing, positions, shown, view, { ...now, zoom: 0 });
    ({ moving, awaited } = positions);
    if (wishes.did(stage, now)) wake();
    if (awaited) return;
    resolved = laidBy(positions);
    tell(data, positions.issues);
  });

  // Where there is no drawing the text takes what is asked for, as soon as it is there
  $effect(() => {
    void asked;
    if (!without || !text) return;
    const { to } = wishes.take();
    if (isOne(to)) void untrack(() => text!.goTo(to));
  });

  // On its own: a style that changes with every frame would take each frame back
  $effect(() => {
    if (!stage || lost || !moving) return;
    const { drawing, positions, clock } = stage;
    return follow(positions, clock, (places, done, runOf) => {
      // Behind the notice only the end is to be seen
      if (done || !still) drawing.place(places, done, still, runOf);
      if (!done) return;
      moving = undefined;
      if (wishes.zoom !== 0) wake();
    });
  });

  // After the effect above: it marks what that has drawn
  $effect(() => {
    if (stage && !lost)
      stage.drawing.mark(...marksOf(visible, { selected: chosen, spotlight }));
  });
  $effect(() => stage?.drawing.point(knownAs(pointedNode)));
  $effect(() =>
    stage?.drawing.setGestures(gestures ?? "drawing", draggable ?? true),
  );

  const toBeSeen = $derived(arranging || lost ? undefined : stage?.drawing);
  const unseen = () => !toBeSeen;
  // The drawing itself, whichever callback it is
  const heard = $derived(onnodepoint && toBeSeen);
  $effect(() => heard?.onPoint((node) => onnodepoint?.(own(node))));
  setOver({ drawing: () => stage?.drawing, unseen, words: () => words });

  const pictures = new PicturesAsked(() => ({
    no: notice || undefined,
    drawing: toBeSeen,
    places: () => shown!.positions,
  }));

  // Untracked, as below: a handler may read and change the application's state
  $effect(() => {
    const now = resolved;
    if (now) untrack(() => onlayout?.(now === "own" ? undefined : now));
  });

  $effect(() => tell(data, issuesOf(visible, data, styles)));

  // With the last node, or with the drawing, goes what may hold the focus: of other data the text itself passes it on
  const isBare = $derived(none || visible.nodes.length === 0);
  $effect.pre(() => {
    if (view && (isBare || without)) passFocusOn(view);
  });
</script>

<div bind:this={view} class="skg" role="group" aria-label={label}>
  <GraphNotices {words} notice={notice || (slow && "slow")} {arranging} />
  {#if !none}
    {#if !without}
      <div class="skg-stage">
        <GraphKeys
          bind:this={keys}
          {label}
          {words}
          drawing={stage?.drawing}
          nodes={visible.nodes}
          selected={chosen}
          {arranging}
          {isStill}
          {clicks}
          onmenu={menus.node}
          onzoom={zoomBy}
          onwhole={fit}
          oncurrent={(node: GraphNode) => oncurrent?.(own<Node>(node))}
        >
          <div
            class={["skg-drawing", arranging && "skg-arranging"]}
            role="img"
            aria-busy={!stage || settling}
            aria-label={words.drawing(
              label,
              visible.nodes.length,
              visible.edges.length,
            )}
            bind:this={container}
          ></div>
        </GraphKeys>
        {#if container && (controls ?? true)}
          <GraphControls {words} onzoom={zoomBy} onwhole={fit} />
        {/if}
        {@render children?.()}
      </div>
    {/if}
    <GraphText
      bind:this={text}
      data={visible}
      {words}
      edgeLabels={typeLabelsOf(sameTypeLabels).edge}
      typed={areTyped(data)}
      selected={chosen}
      onclick={onnodeclick && clicks.click}
      onmenu={menus.node}
      asked={textAsked}
      alone={without !== undefined}
      onask={(now: boolean) => (textAsked = now)}
    />
  {/if}
</div>
