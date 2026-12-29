<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // The pages about the buttons over the drawing and the zoom, synthetic data: a grid of five by five, whose middle
  // node and the one to its right have a colour of their own, by which the browser specs find them. The buttons have
  // the application's words. ?case=controls shows them, controls-off does without, controls-below has them under the
  // drawing, controls-unknown a value that is none of theirs, controls-early calls zoomIn() before the drawing is
  // there. controls-corner and controls-corner-below have named nodes up to the top of a narrow graph. Where WebGL2 is there only in software the page says so in its own words.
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
    fit: "All of it",
    slow: "Drawn plainly here",
  };
  const all: GraphNode[] = Array.from({ length: 25 }, (_, i) => ({
    id: `n${i}`,
    label: "",
  }));

  const isCorner = page.startsWith("controls-corner");
  // Two columns, much higher than wide: the top row is at the top of the drawing, and the right one's names have room
  // up to the drawing's edge, where the buttons over it lie
  const named: GraphNode[] = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i}`,
    label: `Concept ${i}`,
  }));
  const columns = ({ nodes }: { nodes: readonly GraphNode[] }) =>
    new Map(
      nodes.map(({ id }, i) => [
        id,
        { x: 300 * (i % 2), y: 1000 - 200 * Math.floor(i / 2) },
      ]),
    );

  const GIVEN = {
    "controls-off": false,
    "controls-below": "below",
    "controls-corner-below": "below",
    // As from an application without types
    "controls-unknown": "beside" as "below",
  } as const;
  let controls = $state(
    page in GIVEN ? GIVEN[page as keyof typeof GIVEN] : true,
  );

  let nodes = $state.raw(isCorner ? named : all);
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
  <button
    type="button"
    onclick={() => (controls = controls === "below" ? true : "below")}
  >
    Buttons below or over
  </button>
  <button type="button" onclick={() => graph?.zoomIn()}>Call zoomIn()</button>
  <button type="button" onclick={() => graph?.zoomOut()}>Call zoomOut()</button>
  <button type="button" onclick={() => (nodes = [])}>Empty the data</button>
  <button type="button" onclick={() => (nodes = all)}>Fill the data</button>
  <p>Forms sent: <output aria-label="Forms sent">{submitted}</output></p>
  <!-- A graph may stand in an application's form, which its buttons must not send -->
  <form {onsubmit} class={[isCorner && "narrow-graph"]}>
    <GraphView
      bind:this={graph}
      {nodes}
      edges={[]}
      label="Controls"
      layout={isCorner ? columns : "grid"}
      graphStyle={{ node: { size: 10, color: "#999999" } }}
      nodeStyle={({ id }: GraphNode) =>
        id in COLOURS ? { color: COLOURS[id] } : undefined}
      {controls}
      messages={WORDS}
    />
  </form>
</main>
