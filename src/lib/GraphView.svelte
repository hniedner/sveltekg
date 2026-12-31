<!-- @component The graph, drawn and as text. Its props are {@link GraphViewProps}; [the guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#methods) has its methods. -->
<script
  lang="ts"
  generics="Node extends GraphNode = GraphNode, Edge extends GraphEdge = GraphEdge"
>
  import { untrack } from "svelte";
  import { calledBy, looksOf } from "./box/styles.js";
  import { keysIn, knownAs, textIn, usableData } from "./data.js";
  import { passFocusOn } from "./focus.js";
  import GraphDrawing from "./GraphDrawing.svelte";
  import GraphKeys from "./GraphKeys.svelte";
  import GraphNotices from "./GraphNotices.svelte";
  import GraphStage from "./GraphStage.svelte";
  import GraphText from "./GraphText.svelte";
  import { teller } from "./issues.js";
  import { labelWayOf } from "./label-way.js";
  import { followProps } from "./follow-props.svelte.js";
  import { menuOf, type Menus } from "./menu-press.js";
  import { prefersStill } from "./motion.js";
  import { setOver } from "./over.js";
  import { forOwn, own } from "./own.js";
  import { PicturesAsked } from "./pictures-asked.svelte.js";
  import { handlersOf, Pointer } from "./pointer.js";
  import { isOne, laidBy, type Shown, type Wish } from "./present.js";
  import { optionsOf, start, untracked, type Stage } from "./stage.js";
  import { hasDashes } from "./style.js";
  import { areTyped, typeLabelsOf, viewWords } from "./type-labels.js";
  import type { GraphViewProps } from "./props.ts";
  import type { GraphEdge, GraphNode, PictureOptions } from "./types.ts";
  import { hiddenTypes, issuesOf, noneOf, visibleData } from "./visible.js";
  import { Turns } from "./turns.js";
  import { Missing, Waiting } from "./waiting.svelte.js";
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
    showNode,
    showEdge,
    hidden,
    controls,
    onnodeclick,
    onnodedblclick,
    onbackgroundclick,
    onnodecontextmenu,
    onedgecontextmenu,
    onbackgroundcontextmenu,
    oncurrent,
    onedgeclick,
    messages,
    children,
    // As they are: what is read here is told to the drawing alone (follow-props.svelte.ts)
    ...ofDrawing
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
  const looks = $derived(
    looksOf(visible, {
      ...{ graphStyle: sameGraphStyle, typeLabels: sameTypeLabels },
      ...{ nodeStyle: forOwn(sameNodeStyle), edgeStyle: forOwn(sameEdgeStyle) },
      all: data,
    }),
  );
  const chosen = $derived(keysIn(selected));
  const chosenEdges = $derived(keysIn(ofDrawing.selectedEdges));
  const sameOptions = $derived(layoutOptions);
  const options = $derived(optionsOf(sameOptions));
  const givenLayout = $derived(layout ?? "auto");
  const sameLayout = $derived(untracked(own(givenLayout)));
  // Known once the script is there: what is offered before, as from a server, nobody would hear
  let container = $state<HTMLElement>();
  let keys = $state<{ press(node: GraphNode | undefined): void }>();
  // The drawing and where its nodes stand, once the library is loaded
  let stage = $state.raw<Stage>();
  // The drawing once it shows a graph, which may wait for its layout: before, there is nothing to be marked. And the data
  // that it shows, by whose order it is marked: those of before while what boxes need is on its way
  let drawn = $state.raw<Stage["drawing"]>();
  let drawnData = $state.raw<Shown["data"]>();
  // What the methods below ask for; the effect that draws does it, with the data and options as they are by then
  // Another object each time and no count: at the end of an effect that would be read as it was before the step
  let asked = $state.raw({});
  const wake = () => untrack(() => (asked = {}));
  const wishes = new Wishes();
  // No drawing at all, or one the browser has taken away for now
  const missing = new Missing(() => [data, looks.boxes, sameLayout, options]);
  // The browser draws without a graphics card: each picture takes long
  let slow = $state(false);
  const isStill = () => slow || prefersStill();
  let lost = $state(false);
  // What the user or `flyTo` has asked for. Kept here, where it outlasts data that are gone for a moment
  let textAsked = $state<boolean>();
  let text = $state<{ goTo(id: string): Promise<void> }>();
  let view = $state<HTMLElement>();
  const none = $derived(noneOf(data, visible));
  const notice = $derived(none || (missing.why ?? (lost && "lost")));
  let shown: Shown | undefined;
  let resolved = $state<ReturnType<typeof laidBy>>();
  const waiting = new Waiting({
    stage: () => (lost ? undefined : stage),
    lost: () => lost,
    came: wake,
  });
  const turns = new Turns(waiting, wishes, missing);

  // Untracked: an application may call the methods from an effect of its own
  function ask(more: Partial<Wish>): void {
    wishes.ask(more);
    wake();
  }

  /** Lays the graph out anew and shows it whole */
  export function relayout(): void {
    turns.forgive();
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
    onedgeclick: forOwn(onedgeclick),
  }));
  const pointer = new Pointer(clicks);

  const menus = $derived<Menus>({
    node: forOwn(onnodecontextmenu),
    edge: forOwn(onedgecontextmenu),
    background: onbackgroundcontextmenu,
  });

  const arranging = $derived(waiting.arranging);

  // Draws into the element; returns what ends that
  function begin(element: HTMLElement): () => void {
    wishes.begin();
    const end = start(element, pointer, {
      press: (node) => keys?.press(node),
      menu: (under) => menuOf(under, menus),
      dashed: () => hasDashes(looks.styles),
      lost: (now) => (lost = now),
      answered: wake,
      seen: (isOther) => wishes.seen(isOther) && wake(),
      ready: (now) => (stage = now),
      failed: () => missing.is("failed"),
    });
    untrack(() => turns.ahead(data, { layout: sameLayout, options }));
    return () => {
      end();
      turns.end();
      waiting.end();
      stage = shown = drawn = drawnData = undefined;
      lost = false;
    };
  }

  $effect(() => {
    if (!container) return;
    const given = webGL2();
    slow = given === "slow";
    if (given !== "none") return begin(container);
    missing.is("unsupported");
  });

  const tell = teller(() => own(ondataissue));

  // Before the effect below: the first picture has them that way
  $effect(() => stage?.drawing.setLabels(labelWayOf(labels)));

  // Nothing of what stands for a layout that has yet to answer or to be loaded
  function report(positions: Stage["positions"], isHeld: boolean): void {
    if (positions.awaited) return;
    // With no picture to be seen it is as when the drawing cannot be loaded. Said before the application hears of it,
    // which may answer with another graph at once
    if (positions.isBare) turns.fail();
    tell(data, positions.issues);
    if (!positions.isBare && !isHeld) resolved = laidBy(positions);
  }

  // Brings the drawing to the data of now, by the layout that there is for them
  function draw(now: Stage): void {
    const view = { data, visible, ...looks };
    const turn = { layout: sameLayout, options };
    const next = turns.draw(now, turn, view, shown, isStill);
    if (next.shown) {
      [shown, drawn, drawnData] = [next.shown, now.drawing, next.shown.data];
      report(now.positions, next.isHeld);
    }
  }

  $effect(() => {
    void asked;
    // A drawing that is taken away measures nothing: what changes meanwhile is drawn when it is back
    if (stage && !lost) draw(stage);
  });

  // Where there is no drawing the text takes what is asked for, as soon as it is there
  $effect(() => {
    void asked;
    if (!missing.why || !text) return;
    const { to } = wishes.take();
    if (isOne(to)) void untrack(() => text!.goTo(to));
  });

  waiting.follow(() => wishes.zoom !== 0);

  const seen = $derived(arranging || lost ? undefined : drawn);
  followProps(() => ofDrawing, {
    drawing: () => stage?.drawing,
    seen: () => seen,
    kept: () => (lost ? undefined : drawn),
    visible: () => drawnData ?? visible,
    selected: () => chosen,
    selectedEdges: () => chosenEdges,
    isClickable: () => !!onedgeclick,
  });
  // At once: the names of the first picture keep out from under what lies over the drawing
  setOver({
    drawing: () => stage?.drawing,
    unseen: () => !seen,
    words: () => words,
  });

  const pictures = new PicturesAsked(() => ({
    no: notice || undefined,
    // Asked for while a layout is loading, it is of the picture in that
    drawing: waiting.isLoading ? undefined : seen,
    places: () => shown!.positions,
  }));

  // Untracked, as below: a handler may read and change the application's state
  $effect(() => {
    const now = resolved;
    if (now) untrack(() => onlayout?.(now === "own" ? undefined : now));
  });

  $effect(() => tell(data, issuesOf(visible, data, looks.styles)));

  // With the last node, or with the drawing, goes what may hold the focus: of other data the text itself passes it on
  const isBare = $derived(none || visible.nodes.length === 0);
  $effect.pre(() => {
    if (view && (isBare || missing.why)) passFocusOn(view);
  });
</script>

<div bind:this={view} class="skg" role="group" aria-label={label}>
  <GraphNotices {words} notice={notice || (slow && "slow")} {arranging} />
  {#if !none}
    {#if !missing.why}
      <GraphStage
        {words}
        {controls}
        drawing={stage?.drawing}
        onzoom={zoomBy}
        onwhole={fit}
        parts={children}
      >
        <GraphKeys
          bind:this={keys}
          {label}
          {words}
          drawing={stage?.drawing}
          nodes={visible.nodes}
          calledAs={calledBy(looks.boxes, areTyped(data))}
          selected={chosen}
          {arranging}
          {isStill}
          {clicks}
          onmenu={menus.node}
          onzoom={zoomBy}
          onwhole={fit}
          oncurrent={(node: GraphNode) => oncurrent?.(own<Node>(node))}
        >
          <GraphDrawing
            {label}
            {words}
            {visible}
            {arranging}
            isBusy={!stage || waiting.busy}
            onelement={(element?: HTMLElement) => (container = element)}
          />
        </GraphKeys>
      </GraphStage>
    {/if}
    <GraphText
      bind:this={text}
      data={visible}
      {words}
      noteOf={looks.boxes.note}
      edgeLabels={typeLabelsOf(sameTypeLabels).edge}
      typed={areTyped(data)}
      selected={chosen}
      selectedEdges={chosenEdges}
      onedgeclick={onedgeclick && clicks.edge}
      onclick={onnodeclick && clicks.click}
      onmenu={menus.node}
      asked={textAsked}
      alone={missing.was}
      onask={(now: boolean) => (textAsked = now)}
    />
  {/if}
</div>
