<script lang="ts">
  import { untrack } from "svelte";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // The pages about the wheel and fingers, synthetic data: a grid of a b c over d e, each node with a colour of its own,
  // on a page that scrolls. ?case=gestures-shared shares them with the page from the start; gestures-default gives the
  // graph no `gestures` until a button does.
  interface Props {
    page: string;
  }
  const props: Props = $props();

  const COLOURS: Record<string, string> = {
    a: "#d00000",
    b: "#0000d0",
    c: "#00a000",
    d: "#d000d0",
    e: "#00a0a0",
  };
  const nodes: GraphNode[] = [..."abcde"].map((id) => ({ id, label: "" }));

  let gestures = $state<"drawing" | "shared" | undefined>(
    untrack(() => props.page) === "gestures-shared" ? "shared" : undefined,
  );
  const events = $state<string[]>([]);
</script>

<main>
  <h1>SvelteKG test site: gestures</h1>
  <button type="button" onclick={() => (gestures = "shared")}>
    Shared gestures
  </button>
  <button type="button" onclick={() => (gestures = "drawing")}>
    Drawing gestures
  </button>
  <GraphView
    {nodes}
    edges={[{ source: "a", target: "b", type: "part_of" }]}
    label="Gestures"
    layout="grid"
    graphStyle={{ node: { size: 20 }, edge: { color: "#999999", width: 6 } }}
    nodeStyle={({ id }: GraphNode) => ({ color: COLOURS[id] })}
    {...gestures && { gestures }}
    onnodeclick={({ id }: GraphNode) => events.push(`click ${id}`)}
    onbackgroundclick={() => events.push("background click")}
    onnodecontextmenu={({ id }: GraphNode) => events.push(`menu ${id}`)}
  />
  <ul aria-label="Events">
    {#each events as event, index (index)}
      <li>{event}</li>
    {/each}
  </ul>
  <p class="tall">The end of the page is further down.</p>
</main>
