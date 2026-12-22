<script
  lang="ts"
  generics="Node extends GraphNode = GraphNode, Edge extends GraphEdge = GraphEdge"
>
  import { DEV } from "esm-env";
  import { untrack } from "svelte";
  import { usableData } from "./data.js";
  import GraphControls from "./GraphControls.svelte";
  import GraphKeys from "./GraphKeys.svelte";
  import GraphText from "./GraphText.svelte";
  import type { Positions } from "./drawing.ts";
  import { listener, warn } from "./issues.js";
  import { follow, FRAMES } from "./layout/settle.js";
  import { DEFAULT_MESSAGES } from "./messages.js";
  import { isStill } from "./motion.js";
  import { own } from "./own.js";
  import { Pointer, type Handlers, type NodeClick } from "./pointer.js";
  import { after, NO_WISH, present, type Shown, type Wish } from "./present.js";
  import { start, untracked, type Stage } from "./stage.js";
  import { edgeMuted, nodeStates } from "./states.js";
  import { resolveStyles } from "./style.js";
  import type {
    DataIssue,
    EdgeStyle,
    GraphEdge,
    GraphLayout,
    GraphMessages,
    GraphNode,
    GraphStyle,
    LayoutFunction,
    LayoutOptions,
    NodeStyle,
    ResolvedLayout,
    SomeOf,
  } from "./types.ts";
  import { visibleData } from "./visible.js";
  import { hasWebGL2 } from "./webgl.js";

  interface Props {
    /** Another array is other data. Keep one while the data stays: an inline `[]` is another on every update */
    nodes: readonly Node[];
    /** As `nodes`. An edge needs both its nodes */
    edges: readonly Edge[];
    /** The accessible name of the graph */
    label: string;
    /**
     * How the nodes are arranged, `auto` by default. The graph is laid out when the layout or an option it reads
     * changes in value, by `relayout()`, and when it is another graph: one that shares no two nodes with the last. When
     * it grows or shrinks, `hierarchy` and `radial` keep their shape around the node that got or lost the most
     * neighbours, which stays; `force` settles from where the nodes are; under `concentric` and `grid` nodes stay, and
     * new ones go near their neighbours. A function is a layout of the application's own, moved as `hierarchy` is when
     * the graph grows. While its first answer is awaited a notice stands in place of the graph
     */
    layout?: GraphLayout | LayoutFunction<Node, Edge> | undefined;
    layoutOptions?: LayoutOptions | undefined;
    /**
     * Hears which layout the nodes stand in, first and whenever it changes: what `auto` stands for, or the one named.
     * Undefined for one of the application's own. Not called where nothing is drawn
     */
    onlayout?: ((resolved: ResolvedLayout | undefined) => void) | undefined;
    /**
     * The look of the graph, for all nodes and edges and by type. As with `nodes`, another object or function is another
     * look, which costs work: keep one while it says the same. This holds for the callbacks that answer for a node or
     * an edge too
     */
    graphStyle?: GraphStyle | undefined;
    /**
     * A node's own style, over the graph's. What it says must also be in the node's data as text: a style alone does
     * not reach the graph as text, nor a reader who cannot tell the colours apart.
     */
    nodeStyle?: ((node: Node) => SomeOf<NodeStyle> | undefined) | undefined;
    /** An edge's own style, over the graph's, as `nodeStyle` */
    edgeStyle?: ((edge: Edge) => SomeOf<EdgeStyle> | undefined) | undefined;
    /**
     * Hears of what in the data and styles is not drawn as given, once for each data. Without it, development builds
     * warn in the console.
     */
    ondataissue?: ((issue: DataIssue<Node, Edge>) => void) | undefined;
    /** The ids of the nodes drawn as selected. The application owns the selection: a click changes nothing by itself */
    selected?: readonly string[] | undefined;
    /** The id of a node: all but it, its neighbours and the edges among them is muted */
    spotlight?: string | undefined;
    /**
     * Hides the nodes it answers false for, with their edges, from the drawing, the text and the counts. A hidden node
     * keeps its place, so hiding moves nothing.
     */
    showNode?: ((node: Node) => boolean) | undefined;
    /** Hides edges, as `showNode` does nodes */
    showEdge?: ((edge: Edge) => boolean) | undefined;
    /** Whether a node can be dragged; it then stays there until the next layout. True by default */
    draggable?: boolean | undefined;
    /** Whether the buttons to zoom and to show the whole graph are over the drawing. True by default */
    controls?: boolean | undefined;
    /**
     * Called with the application's own node object when its node in the drawing is clicked, for both clicks of a
     * double click too, or its name in the graph as text, which this makes a button
     */
    onnodeclick?: ((node: Node, click: NodeClick) => void) | undefined;
    /** With it a double click on a node does not zoom */
    onnodedblclick?: ((node: Node) => void) | undefined;
    /** A click beside the nodes and edges */
    onbackgroundclick?: (() => void) | undefined;
    /**
     * Hears which node the keys act on: when the focus arrives in the drawing and when it goes to another node, by the
     * keyboard or a press
     */
    oncurrent?: ((node: Node) => void) | undefined;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<GraphMessages> | undefined;
  }

  const {
    nodes,
    edges,
    label,
    layout = "auto",
    layoutOptions,
    onlayout,
    graphStyle,
    nodeStyle,
    edgeStyle,
    ondataissue,
    selected,
    spotlight,
    showNode,
    showEdge,
    draggable = true,
    controls = true,
    onnodeclick,
    onnodedblclick,
    onbackgroundclick,
    oncurrent,
    messages,
  }: Props = $props();

  type Asks<Of, Answer> = ((of: Of) => Answer) | undefined;

  const words = $derived({ ...DEFAULT_MESSAGES, ...messages });
  // Each on its own first: props that are spread all count as changed when one of them is, and only a derived value
  // that stays the same stops there
  const sameNodes = $derived(nodes);
  const sameEdges = $derived(edges);
  const data = $derived(usableData(sameNodes, sameEdges));
  const sameShowNode = $derived(own<Asks<GraphNode, boolean>>(showNode));
  const sameShowEdge = $derived(own<Asks<GraphEdge, boolean>>(showEdge));
  const visible = $derived(visibleData(data, sameShowNode, sameShowEdge));
  const sameGraphStyle = $derived(graphStyle);
  const sameNodeStyle = $derived(
    own<Asks<GraphNode, SomeOf<NodeStyle> | undefined>>(nodeStyle),
  );
  const sameEdgeStyle = $derived(
    own<Asks<GraphEdge, SomeOf<EdgeStyle> | undefined>>(edgeStyle),
  );
  const styles = $derived(
    resolveStyles(visible, {
      graphStyle: sameGraphStyle,
      nodeStyle: sameNodeStyle,
      edgeStyle: sameEdgeStyle,
    }),
  );
  const options = $derived(layoutOptions ?? {});
  const sameLayout = $derived(
    untracked(own<GraphLayout | LayoutFunction>(layout)),
  );
  let container = $state<HTMLElement>();
  let keys = $state<{ press(node: GraphNode | undefined): void }>();
  // The drawing and where its nodes stand, once the library is loaded
  let stage = $state.raw<Stage>();
  // What the methods below ask for; the effect that draws does it, with the data and options as they are by then
  let asked = $state(0);
  let wish = NO_WISH;
  // No drawing at all, or one the browser has taken away for now
  let without = $state<"unsupported" | "failed">();
  let lost = $state(false);
  const notice = $derived(without ?? (lost ? "lost" : undefined));
  // What the user or `flyTo` has asked for. Kept here, where it outlasts data that are gone for a moment
  let textAsked = $state<boolean>();
  let text = $state<{ goTo(id: string): Promise<void> }>();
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
  let resolved = $state<ResolvedLayout | "own">();

  function fail(error: unknown): void {
    without = "failed";
    if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
  }

  // Untracked: an application may call the methods from an effect of its own
  function ask(more: Partial<Wish>): void {
    wish = { ...wish, ...more };
    untrack(() => (asked += 1));
  }

  /** Lays the graph out anew and shows it whole */
  export function relayout(): void {
    ask({ anew: true, zoom: 0 });
  }

  /** Shows the whole graph */
  export function fit(): void {
    ask({ whole: true, zoom: 0 });
  }

  function zoomBy(steps: number): void {
    ask({ zoom: wish.zoom + steps });
  }

  /** Moves the view one step closer, down to a twentieth of the graph */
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
    ask({ to: id });
  }

  const clicks: Handlers = {
    click: (node, click) => onnodeclick?.(own<Node>(node), click),
    dblclick: (node) => {
      onnodedblclick?.(own<Node>(node));
      return onnodedblclick !== undefined;
    },
    background: () => onbackgroundclick?.(),
  };
  const pointer = new Pointer(clicks);

  // Draws into the element; returns what ends that
  function begin(element: HTMLElement): () => void {
    // Asked for while there was nothing to see
    wish = { ...wish, zoom: 0 };
    const end = start(element, pointer, {
      press: (node) => keys?.press(node),
      lost: (now) => (lost = now),
      answered: () => (asked += 1),
      ready: (now) => (stage = now),
      failed: fail,
    });
    return () => {
      end();
      stage = undefined;
      lost = false;
      moving = awaited = undefined;
      shown = undefined;
    };
  }

  $effect(() => {
    if (!container) return;
    if (hasWebGL2()) return begin(container);
    without = "unsupported";
  });

  // Each issue once for the same data
  const unheard = listener();
  function tell(issues: readonly DataIssue[]): void {
    const fresh = unheard(data, issues);
    untrack(() =>
      fresh.forEach((issue) =>
        (ondataissue ?? warn)(own<DataIssue<Node, Edge>>(issue)),
      ),
    );
  }

  function report({ active, issues }: Positions): void {
    resolved = active ?? "own";
    tell(issues);
  }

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
    const now = { ...wish, still: untrack(() => still) };
    wish = NO_WISH;
    shown = present(drawing, positions, shown, view, now);
    ({ moving, awaited } = positions);
    // The answer is shown whole, and then what is asked for until it is there
    if (awaited === "anew") wish = after(now, wish);
    if (!awaited) report(positions);
  });

  // Where there is no drawing the text takes what is asked for, as soon as it is there
  $effect(() => {
    void asked;
    if (!without || !text) return;
    const { to } = wish;
    wish = NO_WISH;
    if (to !== undefined) void untrack(() => text!.goTo(to));
  });

  // On its own: a style that changes with every frame would take each frame back
  $effect(() => {
    if (!stage || lost || !moving) return;
    const { drawing, positions } = stage;
    return follow(positions, FRAMES, (places, done) => {
      drawing.place(places, done);
      if (done) moving = undefined;
    });
  });

  // After the effect above: it marks what that has drawn
  $effect(() => {
    if (!stage || lost) return;
    stage.drawing.mark(
      nodeStates(visible, { selected, spotlight }),
      edgeMuted(visible, spotlight),
    );
  });
  $effect(() => stage?.drawing.setDraggable(draggable));

  // Untracked, as below: a handler may read and change the application's state
  $effect(() => {
    const now = resolved;
    if (now) untrack(() => onlayout?.(now === "own" ? undefined : now));
  });

  $effect(() => tell([...data.issues, ...styles.issues]));
</script>

<div class="skg" role="group" aria-label={label}>
  {#if data.nodes.length === 0}
    <p class="skg-notice">{words.empty}</p>
  {:else}
    {#if notice}
      <p class="skg-notice">{words[notice]}</p>
    {/if}
    <div role="status">
      {#if arranging}
        <p class="skg-notice">{words.arranging}</p>
      {/if}
    </div>
    {#if !without}
      <div class="skg-stage">
        <GraphKeys
          bind:this={keys}
          {label}
          {words}
          drawing={stage?.drawing}
          nodes={visible.nodes}
          {selected}
          {arranging}
          {clicks}
          onzoom={zoomBy}
          onwhole={fit}
          oncurrent={(node: GraphNode) => oncurrent?.(own<Node>(node))}
        >
          <div
            class={["skg-drawing", arranging && "skg-arranging"]}
            role="img"
            aria-busy={settling}
            aria-label={words.drawing(
              label,
              visible.nodes.length,
              visible.edges.length,
            )}
            bind:this={container}
          ></div>
        </GraphKeys>
        {#if controls}
          <GraphControls {words} onzoom={zoomBy} onwhole={fit} />
        {/if}
      </div>
    {/if}
    <GraphText
      bind:this={text}
      data={visible}
      {words}
      {selected}
      onclick={onnodeclick && clicks.click}
      asked={textAsked}
      alone={without !== undefined}
      onask={(now: boolean) => (textAsked = now)}
    />
  {/if}
</div>
