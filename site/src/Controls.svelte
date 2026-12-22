<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // The pages about the buttons over the drawing and the zoom, synthetic data: a grid of five by five, whose middle
  // node and the one to its right have a colour of their own, by which the browser specs find them. The buttons have
  // the application's words. ?case=controls shows them, controls-off does without, controls-early calls zoomIn()
  // before the drawing is there. Where WebGL2 is there only in software the page says so in its own words, and
  // controls-quiet says nothing.
  interface Props {
    page: string;
  }
  const props: Props = $props();
  // The page is chosen once, by its address
  const page = untrack(() => props.page);

  const COLOURS: Record<string, string> = { n12: "#d00000", n13: "#0000d0" };
  const WORDS = {
    controls: "Look around",
    zoomIn: "Closer",
    zoomOut: "Further",
    showWhole: "All of it",
    slow: page === "controls-quiet" ? "" : "Drawn plainly here",
  };
  const all: GraphNode[] = Array.from({ length: 25 }, (_, i) => ({
    id: `n${i}`,
    label: "",
  }));

  let nodes = $state.raw(all);
  let graph = $state<{ zoomIn(): void; zoomOut(): void }>();
  let submitted = $state(0);

  onMount(() => {
    if (page === "controls-early") graph?.zoomIn();
  });

  function onsubmit(event: Event): void {
    event.preventDefault();
    submitted += 1;
  }
</script>

<main>
  <h1>SvelteKG test site: controls</h1>
  <button type="button" onclick={() => graph?.zoomIn()}>Call zoomIn()</button>
  <button type="button" onclick={() => graph?.zoomOut()}>Call zoomOut()</button>
  <button type="button" onclick={() => (nodes = [])}>Empty the data</button>
  <button type="button" onclick={() => (nodes = all)}>Fill the data</button>
  <p>Forms sent: <output aria-label="Forms sent">{submitted}</output></p>
  <!-- A graph may stand in an application's form, which its buttons must not send -->
  <form {onsubmit}>
    <GraphView
      bind:this={graph}
      {nodes}
      edges={[]}
      label="Controls"
      layout="grid"
      graphStyle={{ node: { size: 10, color: "#999999" } }}
      nodeStyle={({ id }: GraphNode) =>
        id in COLOURS ? { color: COLOURS[id] } : undefined}
      controls={page !== "controls-off"}
      messages={WORDS}
    />
  </form>
</main>
