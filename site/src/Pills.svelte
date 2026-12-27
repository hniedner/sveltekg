<script lang="ts">
  import { mount, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import styles from "@coding_doc/sveltekg/styles.css?inline";
  import {
    GraphView,
    type GraphNode,
    type GraphViewProps,
  } from "@coding_doc/sveltekg";
  import site from "./site.css?inline";

  // Pills on nodes of several colours, one under the other, synthetic data. ?case=pills, or -shadow for a graph in a
  // shadow root. `set` in the address gives classes of site.css to what is around the graph from the start, `scheme` the
  // page its color-scheme; the buttons change both while the graph is there. The specs call `window.graph`.
  const props: { page: string } = $props();
  const inShadow = untrack(() => props.page) === "pills-shadow";

  const query = new URLSearchParams(location.search);
  const scheme = (value: string) =>
    document.documentElement.style.setProperty("color-scheme", value);
  scheme(query.get("scheme") ?? "light");

  const classes = new SvelteSet(query.get("set")?.split(","));
  const TOKENS = [
    "pills-orange-label",
    "pills-peach-label",
    "pills-night",
    "pills-clear",
    "pills-on-graph",
    "pills-navy",
    "pills-sun",
    "pills-lime",
  ];
  const toggle = (name: string) =>
    classes.has(name) ? classes.delete(name) : classes.add(name);

  // The second has its colour by its type, the others each of their own; the third has that of the first
  const COLOURS = [
    "#0000ff",
    undefined,
    "#0000ff",
    "#ffffff",
    "#000000",
    "#ffff00",
    "#ff000080",
    "#00a000",
  ];
  const nodes: GraphNode[] = COLOURS.map((_, i) => ({
    id: `n${i}`,
    label: `Concept ${i}`,
    ...(i === 1 && { type: "organ" }),
  }));

  let selected = $state.raw<string[]>([]);
  let spotlight = $state<string>();

  const given: GraphViewProps<GraphNode> = {
    nodes,
    edges: [{ source: "n1", target: "n0" }],
    label: "Pills",
    labels: "pills",
    layout: () =>
      new Map(nodes.map(({ id }, i) => [id, { x: 0, y: -100 * i }])),
    graphStyle: { nodeTypes: { organ: { color: "#ff0000" } } },
    nodeStyle: ({ id }: GraphNode) => {
      const color = COLOURS[Number(id.slice(1))];
      return color === undefined ? undefined : { color };
    },
    get selected() {
      return selected;
    },
    get spotlight() {
      return spotlight;
    },
  };

  const keep = (graph: unknown) => void Object.assign(window, { graph });
  let graph = $state<object>();
  $effect(() => {
    if (graph) keep(graph);
  });

  // What is around the graph has the classes that the buttons give, in a shadow root as on the page
  function shadowed(host: HTMLElement): void {
    const root = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`${styles} ${site}`);
    root.adoptedStyleSheets = [sheet];
    const around = document.createElement("div");
    root.append(around);
    $effect(() => {
      around.className = ["pills-around", ...classes].join(" ");
    });
    keep(mount(GraphView, { target: around, props: given }));
  }
</script>

<main class="drawing-first">
  <h1>SvelteKG test site: pills</h1>
  <button type="button" onclick={() => (selected = ["n1"])}>
    Select the second
  </button>
  <button type="button" onclick={() => (spotlight = "n1")}>
    Spotlight the second
  </button>
  <button type="button" onclick={() => scheme("dark")}>Dark page</button>
  {#each TOKENS as name (name)}
    <button type="button" onclick={() => toggle(name)}>{name}</button>
  {/each}
  <div class="drawn">
    {#if inShadow}
      <div {@attach shadowed}></div>
    {:else}
      <div class={["pills-around", ...classes]}>
        <GraphView bind:this={graph} {...given} />
      </div>
    {/if}
  </div>
</main>
