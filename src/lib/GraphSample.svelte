<script lang="ts">
  import type { Sided } from "./ground.ts";
  import { KINDS } from "./line-kinds.js";
  import { outlineOf } from "./outline.js";
  import type { EdgeStyle, NodeStyle } from "./types.ts";

  interface Props {
    /** Of a node or of an edge */
    sample: {
      node?: Sided<NodeStyle>;
      edge?: Sided<EdgeStyle>;
      share?: number;
    };
  }
  const { sample }: Props = $props();
  const { node, edge, share } = $derived(sample);

  // A wider line would hide its own arrow head, and the drawing has none thinner
  const lineOf = ({ width }: Pick<EdgeStyle, "width">) =>
    Math.min(12, Math.max(1, width));

  // Three dashes and the gaps between them are 18 widths long: those of a wide line are as short as it takes
  const LONG = 25;
  const dashesOf = ({ line }: Pick<EdgeStyle, "line">, width: number) => {
    const { dash, gap } = KINDS[line];
    const unit = Math.min(width, LONG / 18);
    return dash > 0 ? `${dash * unit} ${gap * unit}` : undefined;
  };
</script>

{#if node}
  {const outline = $derived(outlineOf(node, share))}
  <svg
    class="skg-sample"
    width="24"
    height="24"
    viewBox="-12 -12 24 24"
    aria-hidden="true"
  >
    <!-- The border over the fill, as in the drawing: either may let through what is under it -->
    <path d={outline.whole} fill={node.color} />
    {#if node.borderWidth > 0}
      <path d={outline.border} fill={node.borderColor} fill-rule="evenodd" />
    {/if}
  </svg>
{:else if edge}
  {const width = $derived(lineOf(edge))}
  {const half = $derived(width / 2 + 3)}
  <svg
    class="skg-sample"
    width="40"
    height="24"
    viewBox="0 -12 40 24"
    aria-hidden="true"
  >
    <path
      d="M2 0H{2 + LONG}"
      stroke={edge.color}
      stroke-width={width}
      stroke-dasharray={dashesOf(edge, width)}
    />
    <path d="M27 {-half}L38 0L27 {half}Z" fill={edge.color} />
  </svg>
{/if}
