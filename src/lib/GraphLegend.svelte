<!--
@component
What the types of nodes and edges look like, and what the rules by column say. Its props are {@link GraphLegendProps}.
-->
<script lang="ts">
  import { passFocusOn } from "./focus.js";
  import { written } from "./label-text.js";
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
  import { rulesListed, type Sample } from "./legend-rules.js";
  import { checkedBoxes } from "./box/check.js";
  import { CHECKS } from "./box/tools.js";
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

  const boxes = $derived(
    checkedBoxes(CHECKS, graphStyle, {
      nodes: nodes.map((type) => ({ id: type, label: "", type })),
      edges: [],
    }),
  );

  // What the samples stand on. On a server nobody knows
  let ground = $state<Ground>("light");
  const rules = $derived(rulesListed(graphStyle));
  const isPaired = $derived(
    [
      ...styles.nodes,
      ...styles.edges,
      ...rules
        .flatMap(({ entries }) => entries)
        .flatMap(({ samples }) => samples)
        .map((sample) => ("node" in sample ? sample.node : sample.edge)),
      ...nodes.flatMap((type) => boxes.of({ type }) ?? []),
    ].some(hasPair),
  );
  const keysOf = listKeys();
  const nodeKeys = $derived(keysOf(nodes));
  const edgeKeys = $derived(keysOf(edges));
  const hiddenNodes = $derived(new Set(keysIn(quiet(() => hidden?.node))));
  const hiddenEdges = $derived(new Set(keysIn(quiet(() => hidden?.edge))));

  const seen = (sample: Sample) =>
    "node" in sample
      ? {
          ...sample,
          node: sideOf(sample.node, ground),
          box: sample.box && sideOf(sample.box, ground),
        }
      : { edge: sideOf(sample.edge, ground) };
  const textOf = (of: string | readonly [number, number]) =>
    typeof of === "string" ? written(of) || words.blank : words.scale(...of);

  // Unchecked data can have the type 0, which is one
  const named = (of: typeof labels.node, type: string) =>
    String(textOfType(of, type) ?? "") || words.blank;

  const typeLists = $derived([
    {
      key: "node",
      name: words.nodes,
      entries: nodes.map((type, index) => ({
        key: nodeKeys[index],
        toggled: { kind: "node" as const, type },
        text: named(labels.node, type),
        off: hides(hiddenNodes, type),
        samples: [seen({ node: styles.nodes[index], box: boxes.of({ type }) })],
      })),
    },
    {
      key: "edge",
      name: words.edges,
      entries: edges.map((type, index) => ({
        key: edgeKeys[index],
        toggled: { kind: "edge" as const, type },
        text: named(labels.edge, type),
        off: hides(hiddenEdges, type),
        samples: [seen({ edge: styles.edges[index] })],
      })),
    },
  ]);
  // Entries of rules hide nothing: `hidden` knows types only
  const ruleLists = $derived(
    rules.map(({ name, entries }, index) => ({
      key: `rule-${index}`,
      name,
      entries: entries.map(({ of, samples }, index) => ({
        key: String(index),
        toggled: undefined,
        text: textOf(of),
        off: false,
        samples: samples.map(seen),
      })),
    })),
  );
  const lists = $derived(
    [...typeLists, ...ruleLists].filter(({ entries }) => entries.length > 0),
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
  {#each lists as { key, name, entries } (key)}
    <div class="skg-legend-part">
      <span id="{id}-{key}">{name}</span>
      <!-- The role is said again for Safari, which takes it from a list without marks -->
      <ul class="skg-legend-list" role="list" aria-labelledby="{id}-{key}">
        {#each entries as { key, toggled, text, off, samples } (key)}
          <li>
            {#if ontoggle && toggled}
              <button
                type="button"
                class={["skg-entry", "skg-toggle", off && "skg-off"]}
                aria-pressed={!off}
                onclick={() =>
                  ontoggle({ ...toggled, type: givenOf(toggled.type) })}
              >
                {#each samples as sample, index (index)}<GraphSample
                    {sample}
                  />{/each}{text}
              </button>
            {:else}
              <span class="skg-entry">
                {#each samples as sample, index (index)}<GraphSample
                    {sample}
                  />{/each}{text}
              </span>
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
