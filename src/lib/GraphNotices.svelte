<script lang="ts">
  import type { GraphViewMessages } from "./types.ts";

  interface Props {
    words: GraphViewMessages;
    /** What there is to say of the drawing, if anything */
    notice: "unsupported" | "failed" | "lost" | "slow" | false;
    /** The nodes are on their way, out of sight */
    arranging: boolean;
  }
  const { words, notice, arranging }: Props = $props();
</script>

{#if notice}
  <p class="skg-notice">{words[notice]}</p>
{/if}
<div role="status">
  {#if arranging}
    <p class="skg-notice">{words.arranging}</p>
  {/if}
</div>
