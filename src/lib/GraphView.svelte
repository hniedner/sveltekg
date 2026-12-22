<script lang="ts">
  import { DEV } from "esm-env";
  import { untrack } from "svelte";
  import { usableData, type GraphData } from "./data.js";
  import type { Drawing, Positions } from "./drawing.ts";
  import { unheard, warn } from "./issues.js";
  import { DEFAULT_MESSAGES } from "./messages.js";
  import { present, type Shown } from "./present.js";
  import { resolveStyles } from "./style.js";
  import { graphAsText } from "./text.js";
  import type {
    DataIssue,
    EdgeStyle,
    GraphEdge,
    GraphLayout,
    GraphMessages,
    GraphNode,
    GraphStyle,
    LayoutOptions,
    NodeStyle,
    SomeOf,
  } from "./types.ts";
  import { hasWebGL2 } from "./webgl.js";

  interface Props {
    /** Another array is other data. Keep one while the data stays: an inline `[]` is another on every update */
    nodes: readonly GraphNode[];
    /** As `nodes`. An edge needs both its nodes */
    edges: readonly GraphEdge[];
    /** The accessible name of the graph */
    label: string;
    /**
     * How the nodes are arranged, `auto` by default. The graph is laid out when the layout or an option it reads
     * changes in value, by `relayout()`, and when it is another graph: one that shares no two nodes with the last. Else
     * nodes stay, and new ones go near their neighbours.
     */
    layout?: GraphLayout | undefined;
    layoutOptions?: LayoutOptions | undefined;
    /** The look of the graph, for all nodes and edges and by type */
    graphStyle?: GraphStyle | undefined;
    /**
     * A node's own style, over the graph's. What it says must also be in the node's data as text: a style alone does
     * not reach the graph as text, nor a reader who cannot tell the colours apart.
     */
    nodeStyle?:
      ((node: GraphNode) => SomeOf<NodeStyle> | undefined) | undefined;
    /** An edge's own style, over the graph's, as `nodeStyle` */
    edgeStyle?:
      ((edge: GraphEdge) => SomeOf<EdgeStyle> | undefined) | undefined;
    /**
     * Hears of what in the data and styles is not drawn as given, once for each data. Without it, development builds
     * warn in the console.
     */
    ondataissue?: ((issue: DataIssue) => void) | undefined;
    /** Called with the application's own node object when its node in the drawing is clicked */
    onnodeclick?: ((node: GraphNode) => void) | undefined;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<GraphMessages> | undefined;
  }

  const {
    nodes,
    edges,
    label,
    layout = "auto",
    layoutOptions,
    graphStyle,
    nodeStyle,
    edgeStyle,
    ondataissue,
    onnodeclick,
    messages,
  }: Props = $props();

  const words = $derived({ ...DEFAULT_MESSAGES, ...messages });
  // Each on its own first: props that are spread all count as changed when one of them is, and only a derived value
  // that stays the same stops there
  const sameNodes = $derived(nodes);
  const sameEdges = $derived(edges);
  const data = $derived(usableData(sameNodes, sameEdges));
  const sameGraphStyle = $derived(graphStyle);
  const sameNodeStyle = $derived(nodeStyle);
  const sameEdgeStyle = $derived(edgeStyle);
  const styles = $derived(
    resolveStyles(data, {
      graphStyle: sameGraphStyle,
      nodeStyle: sameNodeStyle,
      edgeStyle: sameEdgeStyle,
    }),
  );
  const options = $derived(layoutOptions ?? {});
  let container = $state<HTMLElement>();
  // The drawing and where its nodes stand, once the library is loaded
  let stage = $state.raw<{ drawing: Drawing; positions: Positions }>();
  // What the methods below ask for; the effect that draws does it, with the data and options as they are by then
  let asked = $state(0);
  let anew = false;
  let whole = false;
  // No drawing at all, or one the browser has taken away for now
  let without = $state<"unsupported" | "failed">();
  let lost = $state(false);
  const notice = $derived(without ?? (lost ? "lost" : undefined));
  let textOpen = $state(false);
  let shown: Shown | undefined;

  function fail(error: unknown): void {
    without = "failed";
    if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
  }

  // Untracked: an application may call the methods from an effect of its own
  const ask = () => untrack(() => (asked += 1));

  /** Lays the graph out anew and shows it whole */
  export function relayout(): void {
    anew = true;
    ask();
  }

  /** Shows the whole graph */
  export function fit(): void {
    whole = true;
    ask();
  }

  // Loads the drawing library and draws into the element; returns what ends both
  function start(element: HTMLElement): () => void {
    let ended = false;
    let own: Drawing | undefined;
    import("./drawing.js")
      .then(({ createDrawing, Positions }) => {
        if (ended) return;
        own = createDrawing(element, {
          onnodeclick: (node) => onnodeclick?.(node),
          onLost: () => (lost = true),
          onRestored: () => (lost = false),
        });
        stage = { drawing: own, positions: new Positions() };
      })
      .catch((error: unknown) => {
        if (!ended) fail(error);
      });
    return () => {
      ended = true;
      stage = undefined;
      lost = false;
      shown = undefined;
      own?.destroy();
    };
  }

  $effect(() => {
    if (!container) return;
    if (hasWebGL2()) return start(container);
    without = "unsupported";
  });

  $effect(() => {
    void asked;
    // A drawing that is taken away measures nothing: what changes meanwhile is drawn when it is back
    if (!stage || lost) return;
    const { drawing, positions } = stage;
    const view = { data, layout, layoutOptions: options, styles };
    shown = present(drawing, positions, shown, view, { anew, whole });
    anew = whole = false;
  });

  // Untracked: a handler may read and change the application's state
  let heard: { of?: GraphData; issues: readonly DataIssue[] } = { issues: [] };
  $effect(() => {
    const before = heard.of === data ? heard.issues : [];
    const fresh = unheard(before, [...data.issues, ...styles.issues]);
    heard = { of: data, issues: [...before, ...fresh] };
    untrack(() => fresh.forEach((issue) => (ondataissue ?? warn)(issue)));
  });
</script>

<div class="skg" role="group" aria-label={label}>
  {#if data.nodes.length === 0}
    <p class="skg-notice">{words.empty}</p>
  {:else}
    {#if notice}
      <p class="skg-notice">{words[notice]}</p>
    {/if}
    {#if !without}
      <div
        class="skg-drawing"
        role="img"
        aria-label={words.drawing(label, data.nodes.length, data.edges.length)}
        bind:this={container}
      ></div>
    {/if}
    <details class="skg-text" bind:open={textOpen}>
      <summary>{words.asText(data.nodes.length, data.edges.length)}</summary>
      {#if textOpen}
        <ul>
          {#each graphAsText(data) as item, index (index)}
            <li>
              {item.text}
              {#if item.edges.length > 0}
                <ul>
                  {#each item.edges as edge, at (at)}
                    <li>{edge}</li>
                  {/each}
                </ul>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </details>
  {/if}
</div>
