<!--
@component
What the types of nodes and edges look like. Its props are {@link GraphLegendProps}.
-->
<script lang="ts">
  import { passFocusOn } from "./focus.js";
  import { pressedOnly } from "./press-list.js";
  import GraphSample from "./GraphSample.svelte";
  import { hasPair, sideOf, type Ground } from "./ground.js";
  import { followGround } from "./ground-told.js";
  import { DEFAULT_LEGEND_MESSAGES, mergeMessages } from "./messages.js";
  import {
    givenOf,
    keyOf,
    keysIn,
    knownAs,
    listOf,
    quiet,
    textsOnce,
  } from "./data.js";
  import { resolveStyles } from "./style.js";
  import { listKeys, textOfType, typeLabelsOf } from "./type-labels.js";
  import type { GraphLegendProps } from "./props.ts";
  import { hides } from "./visible.js";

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
  const typesOf = (
    given: readonly string[] | undefined,
    of: "nodeTypes" | "edgeTypes",
  ) => {
    const textOf = textsOnce();
    return (
      listOf(given) ??
      quiet(() => Object.keys(graphStyle?.[of] ?? {})) ??
      []
    )
      .filter((type) => quiet(() => keyOf(textOf(type))) !== undefined)
      .map(knownAs);
  };
  const nodes = $derived(typesOf(nodeTypes, "nodeTypes"));
  const edges = $derived(typesOf(edgeTypes, "edgeTypes"));
  const labels = $derived(typeLabelsOf(typeLabels));
  const styles = $derived(
    resolveStyles(
      {
        nodes: nodes.map((type) => ({ id: type, label: "", type })),
        edges: edges.map((type) => ({ source: "", target: "", type })),
      },
      { graphStyle, typesOnly: true },
    ),
  );

  // What the samples stand on. On a server nobody knows
  let ground = $state<Ground>("light");
  const isPaired = $derived([...styles.nodes, ...styles.edges].some(hasPair));

  const keysOf = listKeys();
  const nodeKeys = $derived(keysOf(nodes));
  const edgeKeys = $derived(keysOf(edges));
  const hiddenNodes = $derived(new Set(keysIn(quiet(() => hidden?.node))));
  const hiddenEdges = $derived(new Set(keysIn(quiet(() => hidden?.edge))));

  const lists = $derived(
    [
      {
        kind: "node" as const,
        name: words.nodes,
        entries: nodes.map((type, index) => ({
          key: nodeKeys[index],
          type,
          text: textOfType(labels.node, type),
          off: hides(hiddenNodes, type),
          sample: { node: sideOf(styles.nodes[index], ground) },
        })),
      },
      {
        kind: "edge" as const,
        name: words.edges,
        entries: edges.map((type, index) => ({
          key: edgeKeys[index],
          type,
          text: textOfType(labels.edge, type),
          off: hides(hiddenEdges, type),
          sample: { edge: sideOf(styles.edges[index], ground) },
        })),
      },
    ].filter(({ entries }) => entries.length > 0),
  );

  // An entry that the application moves in the list, as one that sorts the hidden last, would lose the focus
  let legend = $state<HTMLElement>();
  $effect.pre(() => {
    void lists;
    if (legend) passFocusOn(legend);
  });
</script>

<div
  class="skg-legend"
  role="group"
  aria-label={words.label}
  bind:this={legend}
  {@attach pressedOnly}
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
                onclick={() => ontoggle({ kind, type: givenOf(type) })}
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
  {#if isPaired}
    <span
      class="skg-sample skg-ground"
      aria-hidden="true"
      {@attach followGround((now) => (ground = now))}
    >
      <span class="skg-ground-heard"></span>
    </span>
  {/if}
</div>
