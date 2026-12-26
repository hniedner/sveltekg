<script lang="ts">
  import bodyCode from "./body.ts?highlight";
  import * as body from "./body.ts";
  import Explorer from "./Explorer.svelte";
  import explorerCode from "./Explorer.svelte?highlight";
  import { large } from "./large.ts";
  import lookCode from "./look.ts?highlight";
  import { applyScheme, storedScheme, type Scheme } from "./scheme.ts";
  import Tabs from "./Tabs.svelte";
  import { repository as REPOSITORY } from "./address.ts";

  const LARGE = 2000;
  let isLarge = $state(false);
  const data = $derived(isLarge ? large(LARGE) : body);
  let scheme = $state<Scheme>(storedScheme());

  const tabs = [
    { id: "component", label: "Component", ...explorerCode },
    { id: "look", label: "Look", ...lookCode },
    { id: "data", label: "Data", ...bodyCode },
  ];
</script>

<main>
  <header>
    <h1>SvelteKG</h1>
    <label>
      Colours
      <select
        value={scheme}
        onchange={({ currentTarget }) => {
          scheme = currentTarget.value as Scheme;
          applyScheme(scheme);
        }}
      >
        <option value="system">As the system</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  </header>
  <p class="lead">
    A graph view for Svelte 5: {data.nodes.length} nodes, {data.edges.length} edges.
    Click a node to select it, double-click or search for one to see what it is joined
    to, and open its menu with a secondary click or a long press. With the keyboard,
    go into the drawing with Tab and from node to node with the arrow keys.
  </p>
  {#key isLarge}
    <Explorer nodes={data.nodes} edges={data.edges} />
  {/key}
  <p>
    <button type="button" onclick={() => (isLarge = !isLarge)}>
      {isLarge
        ? "Back to the human body"
        : `Try ${LARGE.toLocaleString("en")} made-up nodes`}
    </button>
  </p>
  <p>
    The wheel zooms with Ctrl or Cmd held, so that the page still scrolls. The
    page runs under <code>default-src 'self'</code> without an exception. The words
    of the human body were written by hand for this page and are no medical reference.
  </p>
  <h2 id="source">The code of this example</h2>
  <Tabs labelledby="source" {tabs} />
  <footer>
    <a href={REPOSITORY}>SvelteKG on GitHub</a>
    <a href="https://www.npmjs.com/package/@coding_doc/sveltekg">On npm</a>
    <a href="{REPOSITORY}/blob/main/docs/guide.md">Guide</a>
  </footer>
</main>
