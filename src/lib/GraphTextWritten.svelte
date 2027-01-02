<script lang="ts">
  import type { WrittenEntry } from "./text.js";

  interface Props {
    entries: readonly WrittenEntry[];
  }
  const { entries }: Props = $props();
</script>

<ul class="skg-list">
  {#each entries as { key, title, lines } (key)}
    <li>
      <bdi>{title}</bdi>
      {#if lines.length > 0}
        <ul>
          {#each lines as { heading, names }, index (index)}
            <li>
              <bdi>{heading}</bdi>
              <!-- Names have commas of their own -->
              {#each names as name, at (at)}{at > 0 ? "; " : ""}<bdi>
                  {name}
                </bdi>{/each}
            </li>
          {/each}
        </ul>
      {/if}
    </li>
  {/each}
</ul>
