<!-- The element the drawing library draws into, and what a screen reader hears of it. -->
<script lang="ts">
  import type { Attachment } from "svelte/attachments";
  import type { GraphViewMessages, GraphNode, GraphEdge } from "./types.ts";

  interface Props {
    label: string;
    words: GraphViewMessages;
    /** Those that are drawn */
    visible: {
      nodes: readonly GraphNode[];
      edges: readonly GraphEdge[];
    };
    /** The nodes are not shown while they are on their way */
    arranging: boolean;
    isBusy: boolean;
    /** Hears of the element, and of none when it goes */
    onelement: (element?: HTMLElement) => void;
  }
  const { label, words, visible, arranging, isBusy, onelement }: Props =
    $props();

  const told: Attachment<HTMLElement> = (element) => {
    onelement(element);
    return () => onelement(undefined);
  };
</script>

<div
  class={["skg-drawing", arranging && "skg-arranging"]}
  role="img"
  aria-busy={isBusy}
  aria-label={words.drawing(label, visible.nodes.length, visible.edges.length)}
  {@attach told}
></div>
