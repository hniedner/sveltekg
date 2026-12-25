<!--
@component
What the types of nodes and edges look like. Its props are {@link GraphLegendProps}.
-->
<script lang="ts">
  import { tick } from "svelte";
  import GraphSample from "./GraphSample.svelte";
  import { DEFAULT_LEGEND_MESSAGES, mergeMessages } from "./messages.js";
  import { isTextual } from "./data.js";
  import { resolveStyles } from "./style.js";
  import { keysOf, textOfType } from "./type-labels.js";
  import type { GraphLegendProps } from "./props.ts";

  const {
    graphStyle,
    nodeTypes,
    edgeTypes,
    typeLabels,
    hidden,
    ontoggle,
    messages,
  }: GraphLegendProps = $props();

  const words = $derived(mergeMessages(DEFAULT_LEGEND_MESSAGES, messages));
  const id = $props.id();

  // A type's own style is the one a node or edge of it has that says nothing itself
  const nodes = $derived(
    (nodeTypes ?? Object.keys(graphStyle?.nodeTypes ?? {})).filter(isTextual),
  );
  const edges = $derived(
    (edgeTypes ?? Object.keys(graphStyle?.edgeTypes ?? {})).filter(isTextual),
  );
  const styles = $derived(
    resolveStyles(
      {
        nodes: nodes.map((type) => ({ id: type, label: "", type })),
        edges: edges.map((type) => ({ source: "", target: "", type })),
      },
      { graphStyle },
    ),
  );

  const nodeKeys = $derived(keysOf(nodes));
  const edgeKeys = $derived(keysOf(edges));

  const lists = $derived(
    [
      {
        kind: "node" as const,
        name: words.nodes,
        entries: nodes.map((type, index) => ({
          key: nodeKeys[index],
          type,
          text: textOfType(typeLabels?.node, type),
          off: hidden?.node?.includes(type) ?? false,
          sample: { node: styles.nodes[index] },
        })),
      },
      {
        kind: "edge" as const,
        name: words.edges,
        entries: edges.map((type, index) => ({
          key: edgeKeys[index],
          type,
          text: textOfType(typeLabels?.edge, type),
          off: hidden?.edge?.includes(type) ?? false,
          sample: { edge: styles.edges[index] },
        })),
      },
    ].filter(({ entries }) => entries.length > 0),
  );

  // An entry that the application moves in the list, as one that sorts the hidden last, would lose the focus
  let legend = $state<HTMLElement>();
  $effect.pre(() => {
    void lists;
    const held = document.activeElement;
    if (!(held instanceof HTMLElement) || !legend?.contains(held)) return;
    void tick().then(() => {
      if (document.activeElement === document.body) held.focus();
    });
  });
</script>

<div
  class="skg-legend"
  role="group"
  aria-label={words.label}
  bind:this={legend}
>
  {#each lists as { kind, name, entries } (kind)}
    <div class="skg-legend-part">
      <span id="{id}-{kind}">{name}</span>
      <!-- The role is said again for Safari, which takes it from a list without marks -->
      <ul class="skg-legend-list" role="list" aria-labelledby="{id}-{kind}">
        {#each entries as { key, type, text, off, sample } (key)}
          <li>
            {#if ontoggle}
              <button
                type="button"
                class={["skg-entry", "skg-toggle", off && "skg-off"]}
                aria-pressed={!off}
                onclick={() => ontoggle({ kind, type })}
              >
                <GraphSample {sample} />{text}
              </button>
            {:else}
              <span class="skg-entry"><GraphSample {sample} />{text}</span>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</div>
