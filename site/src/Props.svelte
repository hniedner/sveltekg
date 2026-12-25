<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { GraphMinimap, GraphView } from "@coding_doc/sveltekg";
  import type { GraphLayout } from "@coding_doc/sveltekg";
  import {
    SHAPES,
    VIEWS,
    type ShapeName,
    type ViewName,
  } from "../../test/made-up.ts";
  import { graph as dataOf } from "../../test/graphs.ts";

  // The pages of the promises about layouts and names, made-up data. ?case=props has a shape of a size (`shape`, `size`)
  // or the edges that `edges` says (`a>b` apart by spaces), in a view of one of three sizes (`view`), in a `layout`. The
  // nodes are pure blue and the edges pure red, by which the browser specs find them. `map` puts the overview map there, and `width` is that of the
  // edges.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  untrack(() => props.page);
  const asked = new URLSearchParams(location.search);
  const view = (asked.get("view") ?? "wide") as ViewName;
  const layout = (asked.get("layout") ?? "auto") as GraphLayout;
  const edges = asked.get("edges");
  const size = Number(asked.get("size") ?? 7);
  const width = Number(asked.get("width") ?? 2);

  // A word without `>` is a node of its own
  const fromWords = (words: string) => {
    const ids = [...new Set(words.split(/[> ]/))].sort();
    const joined = words.split(" ").filter((word) => word.includes(">"));
    const names = [
      "kettle",
      "lantern",
      "anchor",
      "bellows",
      "compass",
      "drum",
      "anvil",
      "flute",
      "ladder",
    ];
    const data = dataOf(ids.join(" "), joined.join(" "));
    return {
      ...data,
      nodes: ids.map((id, i) => ({ id, label: names[i] ?? id })),
    };
  };
  const data = edges
    ? fromWords(edges)
    : SHAPES[(asked.get("shape") ?? "wide") as ShapeName](size);

  let graph = $state<{
    fit(): void;
    zoomIn(): void;
    flyTo(id: string): void;
  }>();
  onMount(() => void Object.assign(window, { graph, views: VIEWS }));
</script>

<main>
  <div class={["props", `props-${view}`]}>
    <GraphView
      bind:this={graph}
      nodes={data.nodes}
      edges={data.edges}
      label="Made up"
      {layout}
      graphStyle={{
        node: { color: "#0000ff" },
        edge: { color: "#ff0000", width },
      }}
    >
      {#if asked.has("map")}
        <GraphMinimap />
      {/if}
    </GraphView>
  </div>
</main>
