<script lang="ts">
  import { outlineOf } from "./outline.js";
  import type { EdgeStyle, NodeStyle } from "./types.ts";

  interface Props {
    node?: NodeStyle | undefined;
    edge?: EdgeStyle | undefined;
  }
  const { node, edge }: Props = $props();

  // A wider line would hide its own arrow head
  const LINE = 12;
</script>

{#if node}
  {@const { path, within } = outlineOf(node)}
  <svg
    class="skg-sample"
    width="24"
    height="24"
    viewBox="-12 -12 24 24"
    aria-hidden="true"
  >
    {#if node.borderWidth > 0}
      <path d={path} fill={node.borderColor} />
    {/if}
    <path d={path} transform={within} fill={node.color} />
  </svg>
{:else if edge}
  {@const width = Math.min(edge.width, LINE)}
  {@const half = width / 2 + 3}
  <svg
    class="skg-sample"
    width="40"
    height="24"
    viewBox="0 -12 40 24"
    aria-hidden="true"
  >
    <path d="M2 0H28" stroke={edge.color} stroke-width={width} />
    <path d="M27 {-half}L38 0L27 {half}Z" fill={edge.color} />
  </svg>
{/if}
