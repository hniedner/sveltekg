<script lang="ts">
  import { DEV } from "esm-env";
  import type { Drawing } from "./drawing.ts";
  import { DEFAULT_MESSAGES } from "./messages.js";
  import { graphAsText } from "./text.js";
  import type { GraphEdge, GraphMessages, GraphNode } from "./types.ts";
  import { hasWebGL2 } from "./webgl.js";

  interface Props {
    nodes: readonly GraphNode[];
    edges: readonly GraphEdge[];
    /** The accessible name of the graph */
    label: string;
    /** Called with the application's own node object when its node in the drawing is clicked */
    onNodeClick?: (node: GraphNode) => void;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<GraphMessages>;
  }

  const { nodes, edges, label, onNodeClick, messages }: Props = $props();

  const words = $derived({ ...DEFAULT_MESSAGES, ...messages });
  let container = $state<HTMLElement>();
  let drawing = $state.raw<Drawing>();
  let notice = $state<"unsupported" | "failed">();
  let textOpen = $state(false);

  function fail(error: unknown): void {
    notice = "failed";
    if (DEV) console.error("SvelteKG: the graph could not be drawn.", error);
  }

  // Loads the drawing library and draws into the element; returns what ends both
  function start(element: HTMLElement): () => void {
    let ended = false;
    let own: Drawing | undefined;
    import("./drawing.js")
      .then(({ createDrawing }) => {
        if (ended) return;
        own = createDrawing(element, (node) => onNodeClick?.(node));
        drawing = own;
      })
      .catch((error: unknown) => {
        if (!ended) fail(error);
      });
    return () => {
      ended = true;
      drawing = undefined;
      own?.destroy();
    };
  }

  $effect(() => {
    if (!container) return;
    if (hasWebGL2()) return start(container);
    notice = "unsupported";
  });
  $effect(() => drawing?.show(nodes, edges));
</script>

<div class="skg" role="group" aria-label={label}>
  {#if nodes.length === 0}
    <p class="skg-notice">{words.empty}</p>
  {:else}
    {#if notice}
      <p class="skg-notice">{words[notice]}</p>
    {:else}
      <div
        class="skg-drawing"
        role="img"
        aria-label={words.drawing(label, nodes.length, edges.length)}
        bind:this={container}
      ></div>
    {/if}
    <details class="skg-text" bind:open={textOpen}>
      <summary>{words.asText(nodes.length, edges.length)}</summary>
      {#if textOpen}
        <ul>
          {#each graphAsText(nodes, edges) as item, index (index)}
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
