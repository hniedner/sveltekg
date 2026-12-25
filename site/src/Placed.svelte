<script lang="ts">
  import { mount, untrack } from "svelte";
  import styles from "@coding_doc/sveltekg/styles.css?inline";
  import { GraphView, type GraphNode } from "@coding_doc/sveltekg";

  // A graph in places that change what a pixel is, or what a stylesheet says there. Synthetic data, three nodes.
  // ?case=placed-column has a width of its own, -zoom and -scale show it at another scale, -scrolled lies far down in a
  // container that scrolls and is moved and scaled itself, in a page that scrolls, and -shadow stands in a shadow root whose
  // stylesheet alone has the package's
  const { page }: { page: string } = $props();
  const [, place, share = "300px"] = $derived(page.split("-"));

  const COLOURS = { red: "#d00000", blue: "#0000d0", green: "#00a000" };
  const nodes = Object.keys(COLOURS).map((id): GraphNode => ({
    id,
    label: `Node ${id}`,
  }));
  // Far from the middle, where a place that is reckoned at another scale is another place
  const layout = () =>
    new Map([
      ["red", { x: 0, y: 0 }],
      ["blue", { x: 200, y: 0 }],
      ["green", { x: 200, y: -120 }],
    ]);
  let clicked = $state("");
  let asked = $state("");
  const given = {
    ...{ nodes, edges: [], label: "Placed", layout },
    nodeStyle: ({ id }: GraphNode) => ({
      color: COLOURS[id as keyof typeof COLOURS],
      size: 12,
    }),
    onnodeclick: ({ id }: GraphNode) => (clicked = id),
    onnodecontextmenu: ({ id }: GraphNode) => (asked = id),
  };

  function shadowed(host: HTMLElement): void {
    const root = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(
      untrack(() => `${styles} .skg { --skg-height: ${share} }`),
    );
    root.adoptedStyleSheets = [sheet];
    mount(GraphView, { target: root, props: given });
  }
</script>

<main class="placed-{place}">
  {#if place === "shadow"}
    <div class="host" {@attach shadowed}></div>
  {:else}
    <GraphView {...given} />
  {/if}
</main>
<output>{clicked} {asked}</output>
