<script lang="ts">
  import bodyCode from "./body.ts?highlight";
  import * as body from "./body.ts";
  import Explorer from "./Explorer.svelte";
  import explorerCode from "./Explorer.svelte?highlight";
  import { large } from "./large.ts";
  import lookCode from "./look.ts?highlight";
  import { applyScheme, storedScheme, type Scheme } from "./scheme.ts";
  import Tabs from "./Tabs.svelte";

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
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  </header>
  <p class="lead">
    A graph view for Svelte 5, here with {data.nodes.length.toLocaleString(
      "en",
    )}
    nodes. Double-click one, or search for it, to see what it is joined to.
  </p>
  {#key isLarge}
    <Explorer
      label={isLarge ? "Made-up graph" : "The human body"}
      nodes={data.nodes}
      edges={data.edges}
    />
  {/key}
  <p>
    <button type="button" onclick={() => (isLarge = !isLarge)}>
      {isLarge
        ? "Back to the human body"
        : `Try ${LARGE.toLocaleString("en")} made-up nodes`}
    </button>
  </p>
  <h2>What to try</h2>
  <ul>
    <li>
      A click or a tap selects a node, and a double one shows what it is joined
      to. A secondary click or a long press opens its menu.
    </li>
    <li>
      Drag a node, or the background. The wheel zooms with Ctrl or Cmd held, and
      two fingers do on a phone, so that the page still scrolls.
    </li>
    <li>
      With the keyboard go into the drawing with Tab, and from node to node with
      the arrow keys. Open “Graph as text” below it to read all of it.
    </li>
    <li>Press a type below the drawing to hide it.</li>
  </ul>
  <h2>Install</h2>
  <pre class="install"><code>npm install {PACKAGE}</code></pre>
  <p>
    This page runs under <code>default-src 'self'</code> without an exception. The
    words of the human body were written by hand for it and are no medical reference.
  </p>
  <h2 id="source">The code of this example</h2>
  <Tabs labelledby="source" {tabs} />
  <footer>
    <a href={REPOSITORY}>SvelteKG on GitHub</a>
    <a href="https://www.npmjs.com/package/@coding_doc/sveltekg">On npm</a>
    <a href="{REPOSITORY}/blob/main/docs/guide.md">Guide</a>
  </footer>
</main>
