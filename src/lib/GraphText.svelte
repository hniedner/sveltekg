<script lang="ts">
  import type { GraphData } from "./data.ts";
  import { graphAsText } from "./text.js";
  import type { GraphMessages } from "./types.ts";

  interface Props {
    data: GraphData;
    words: GraphMessages;
    /** Its entries are made only while it is open */
    open: boolean;
    onopen: (open: boolean) => void;
  }
  const { data, words, open, onopen }: Props = $props();
</script>

<details
  class="skg-text"
  {open}
  ontoggle={({ currentTarget }) => onopen(currentTarget.open)}
>
  <summary>{words.asText(data.nodes.length, data.edges.length)}</summary>
  {#if open}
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
