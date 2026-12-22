<script lang="ts">
  import { tick } from "svelte";
  import GraphSample from "./GraphSample.svelte";
  import { DEFAULT_LEGEND_MESSAGES } from "./messages.js";
  import { resolveStyles } from "./style.js";
  import type { GraphStyle, LegendEntry, LegendMessages } from "./types.ts";

  interface Props {
    /** The same as `GraphView` has */
    graphStyle?: GraphStyle | undefined;
    /** What is listed, in this order. By default the types that `graphStyle` has a style for */
    nodeTypes?: readonly string[] | undefined;
    edgeTypes?: readonly string[] | undefined;
    /** The text of a type, which is the type itself where there is none */
    labels?:
      | {
          readonly nodes?: Readonly<Record<string, string>> | undefined;
          readonly edges?: Readonly<Record<string, string>> | undefined;
        }
      | undefined;
    /** The types that are not shown. The application holds them, and hides them by `showNode` and `showEdge` */
    hidden?:
      | {
          readonly nodes?: readonly string[] | undefined;
          readonly edges?: readonly string[] | undefined;
        }
      | undefined;
    /** With it each entry is a button that shows and hides its type; it changes nothing by itself */
    ontoggle?: ((entry: LegendEntry) => void) | undefined;
    /** Replaces the component's own words, each on its own */
    messages?: Partial<LegendMessages> | undefined;
  }
  const {
    graphStyle,
    nodeTypes,
    edgeTypes,
    labels,
    hidden,
    ontoggle,
    messages,
  }: Props = $props();

  const words = $derived({ ...DEFAULT_LEGEND_MESSAGES, ...messages });
  const id = $props.id();

  // A type's own style is the one a node or edge of it has that says nothing itself
  const nodes = $derived(nodeTypes ?? Object.keys(graphStyle?.nodeTypes ?? {}));
  const edges = $derived(edgeTypes ?? Object.keys(graphStyle?.edgeTypes ?? {}));
  const styles = $derived(
    resolveStyles(
      {
        nodes: nodes.map((type) => ({ id: type, label: "", type })),
        edges: edges.map((type) => ({ source: "", target: "", type })),
      },
      { graphStyle },
    ),
  );

  // A type may be named as something every object has
  const textOf = (
    of: Readonly<Record<string, string>> | undefined,
    type: string,
  ) => (of && Object.hasOwn(of, type) && of[type]) || type;
  // Its own through any order of the list, also when a type is listed twice
  const keyOf = (types: readonly string[], index: number) =>
    `${types.slice(0, index).filter((type) => type === types[index]).length} ${types[index]}`;

  const lists = $derived(
    [
      {
        kind: "node" as const,
        name: words.nodes,
        entries: nodes.map((type, index) => ({
          key: keyOf(nodes, index),
          type,
          text: textOf(labels?.nodes, type),
          off: hidden?.nodes?.includes(type) ?? false,
          sample: { node: styles.nodes[index] },
        })),
      },
      {
        kind: "edge" as const,
        name: words.edges,
        entries: edges.map((type, index) => ({
          key: keyOf(edges, index),
          type,
          text: textOf(labels?.edges, type),
          off: hidden?.edges?.includes(type) ?? false,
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
                <GraphSample {...sample} />{text}
              </button>
            {:else}
              <span class="skg-entry"><GraphSample {...sample} />{text}</span>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</div>
