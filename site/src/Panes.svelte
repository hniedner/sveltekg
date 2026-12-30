<script lang="ts">
  import { untrack } from "svelte";
  import {
    GraphView,
    type GraphEdge,
    type GraphNode,
  } from "@coding_doc/sveltekg";

  // The pages with a graph in a pane whose height the user sets, by the pointer or by the keyboard, above a list that has
  // the rest. Synthetic data, a tree. Each word after ?case=pane is a class of the pane (site.css): what gives the drawing
  // its height, and how the pane lays out what is in it. ?case=pane-force settles 300 nodes, pane-bar has a line of the
  // application's own above the graph, pane-none no height, and
  // pane-controls the buttons over the drawing, pane-below under it.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);
  const words = page.split("-").slice(1);
  const isForce = words.includes("force");

  const nodes = Array.from(
    { length: isForce ? 300 : 40 },
    (_, i): GraphNode => ({ id: `n${i}`, label: `Concept ${i}` }),
  );
  const edges = nodes.slice(1).map(({ id }, i): GraphEdge => ({
    source: id,
    target: `n${Math.floor(i / 3)}`,
  }));

  const [LEAST, MOST] = [120, 560];
  const STEP = 20;
  let height = $state(400);
  let isHidden = $state(false);
  let pane = $state<HTMLElement>();
  let graph = $state<{ relayout(): void }>();

  const resize = (to: number) => {
    height = Math.round(Math.min(MOST, Math.max(LEAST, to)));
  };
  $effect(() => {
    if (pane && !words.includes("none")) pane.style.height = `${height}px`;
  });
</script>

<main>
  <h1>SvelteKG test site: panes</h1>
  <button type="button" onclick={() => (isHidden = !isHidden)}>
    {isHidden ? "Show the graph" : "Hide the graph"}
  </button>
  <button type="button" onclick={() => graph?.relayout()}>Lay out anew</button>
  <button
    type="button"
    onclick={() => {
      resize(LEAST);
      graph?.relayout();
    }}
  >
    Low, and laid out for that
  </button>
  <div class="panes">
    <div
      bind:this={pane}
      class={["pane", ...words.map((word) => `pane-${word}`)]}
      role="region"
      aria-label="Graph"
      hidden={isHidden}
    >
      {#if words.includes("bar")}
        <p>The application's own line</p>
      {/if}
      <GraphView
        bind:this={graph}
        {nodes}
        {edges}
        label="Panes"
        controls={words.includes("below")
          ? "below"
          : words.includes("controls")}
        layout={isForce ? "force" : "auto"}
        graphStyle={{ node: { color: "#0000d0" }, edge: { color: "#00a000" } }}
      />
    </div>
    <div
      class="pane-divider"
      role="slider"
      aria-label="Height of the graph"
      aria-orientation="vertical"
      aria-valuemin={LEAST}
      aria-valuemax={MOST}
      aria-valuenow={height}
      tabindex="0"
      onpointerdown={(event) =>
        event.currentTarget.setPointerCapture(event.pointerId)}
      onpointermove={({ currentTarget, pointerId, clientY }) => {
        if (!currentTarget.hasPointerCapture(pointerId) || !pane) return;
        // The pointer keeps the middle of the divider, by which it takes hold of it
        const { top } = pane.getBoundingClientRect();
        resize(clientY - top - currentTarget.offsetHeight / 2);
      }}
      onkeydown={(event) => {
        if (event.key === "ArrowUp") resize(height - STEP);
        else if (event.key === "ArrowDown") resize(height + STEP);
        else if (event.key === "Home") resize(LEAST);
        else return;
        event.preventDefault();
      }}
    ></div>
    <ul class="pane-rest" aria-label="Concepts">
      {#each nodes as { id, label } (id)}
        <li>{label}</li>
      {/each}
    </ul>
  </div>
</main>
