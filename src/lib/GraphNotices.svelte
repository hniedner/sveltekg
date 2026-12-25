<script lang="ts">
  import type { GraphViewMessages } from "./types.ts";

  interface Props {
    words: GraphViewMessages;
    /** What there is to say of the graph, if anything */
    notice:
      "empty" | "refused" | "unsupported" | "failed" | "lost" | "slow" | false;
    /** The nodes are on their way, out of sight */
    arranging: boolean;
  }
  const { words, notice, arranging }: Props = $props();
</script>

<!-- There before its words, and from the server: a screen reader tells what comes into it, and not again what was there -->
<div role="status" aria-atomic="false">
  {#if notice}
    <p class="skg-notice">{words[notice]}</p>
  {/if}
  {#if arranging}
    <p class="skg-notice skg-passing">{words.arranging}</p>
  {/if}
</div>
