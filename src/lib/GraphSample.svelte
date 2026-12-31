<script lang="ts">
  import type { Sided } from "./ground.ts";
  import { KINDS } from "./line-kinds.js";
  import { boxSample } from "./box/sample.js";
  import { outlineOf } from "./outline.js";
  import { INK, reachOfStrokes, strokesAt } from "./strokes.js";
  import type { EdgeStyle, NodeBox, NodeStyle } from "./types.ts";

  interface Props {
    /** Of a node or of an edge */
    sample: {
      node?: Sided<NodeStyle>;
      /** Of a node that is a box */
      box?: Sided<NodeBox> | undefined;
      edge?: Sided<EdgeStyle> & { readonly mark?: "struck" | undefined };
      share?: number;
    };
  }
  const { sample }: Props = $props();
  const { node, box, edge, share } = $derived(sample);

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

{#if node && box}
  {const parts = $derived(boxSample(node, box.textColor))}
  <svg
    class="skg-sample"
    width="24"
    height="24"
    viewBox="-12 -12 24 24"
    aria-hidden="true"
  >
    {#each parts as { d, fill } (d)}
      <path {d} {fill} fill-rule="evenodd" />
    {/each}
  </svg>
{:else if node}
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
    {#if edge.mark}
      <!-- About the middle of what the line has before its head -->
      {#each strokesAt(reachOfStrokes(width)) as [from, to] (from.along)}
        <path
          d="M{17 + from.along} {from.across}L{17 + to.along} {to.across}"
          stroke={edge.color}
          stroke-width={INK}
        />
      {/each}
    {/if}
  </svg>
{/if}
