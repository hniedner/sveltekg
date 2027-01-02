<script lang="ts">
  import startCode from "../../README.md?highlight";
  import bodyCode from "./body.ts?highlight";
  import * as body from "./body.ts";
  import Explorer from "./Explorer.svelte";
  import explorerCode from "./Explorer.svelte?highlight";
  import { large } from "./large.ts";
  import LineWays from "./LineWays.svelte";
  import lookCode from "./look.ts?highlight";
  import { applyScheme, storedScheme, type Scheme } from "./scheme.ts";
  import TableExample from "./TableExample.svelte";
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

  const doc = (path: string) => `${REPOSITORY}/blob/main/${path}`;

  // Each from README.md
  const reasons = [
    [
      "Names you can read",
      "Names of nodes at rest do not lie over each other, and more of them appear as one comes closer.",
    ],
    [
      "Not only for the mouse",
      "The drawing works by keyboard and by touch, and the whole graph is there as text too.",
    ],
    [
      "A strict policy stays strict",
      "It needs no exception in a content-security policy of default-src 'self'; script-src 'self'; style-src 'self'.",
    ],
    [
      "Your data stays yours",
      "What a node or an edge means, what is selected and what is hidden is your application's. Every callback hands your own objects back.",
    ],
    [
      "Quick at a few thousand nodes",
      "Drawn with WebGL2. On a fast Mac 2,000 nodes with their labels are there in less than half a second.",
    ],
  ];

  // Checked at these pages on 27 December 2026
  const others = [
    {
      name: "Svelte Flow",
      home: "https://svelteflow.dev/",
      says: "A library for node-based editors and interactive diagrams. Its nodes are Svelte components, and dragging them and adding and removing edges are built in. MIT.",
      when: "Take it for a flow chart or an editor, or where a node is a component of yours.",
    },
    {
      name: "sigma.js",
      home: "https://www.sigmajs.org/",
      says: "A WebGL library for graphs of hundreds of thousands of nodes and edges, built on graphology, for any framework. MIT. SvelteKG draws with it.",
      when: "Take it for tens of thousands of nodes and more, or to build the view yourself.",
    },
    {
      name: "Cytoscape.js",
      home: "https://js.cytoscape.org/",
      says: "A graph theory library for visualisation and analysis, with algorithms from breadth-first search to PageRank. MIT.",
      when: "Take it where you need to analyse a graph as well as draw it.",
    },
  ];
</script>

<header class="hero">
  <div class="top">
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
  </div>
  <p class="sentence">{SENTENCE}</p>
  <p class="ways">
    <a class="primary" href="#start">Get started</a>
    <a class="secondary" href={REPOSITORY}>GitHub</a>
  </p>
</header>

<main>
  <section aria-labelledby="demo">
    <h2 id="demo" class="aside">Live demo</h2>
    {#key isLarge}
      <Explorer
        label={isLarge ? "Made-up graph" : "The human body"}
        nodes={data.nodes}
        edges={data.edges}
      />
    {/key}
    <div class="under">
      <p>
        {data.nodes.length.toLocaleString("en")} nodes. Double-click one, or search
        for it, to see what it is joined to.
      </p>
      <button type="button" onclick={() => (isLarge = !isLarge)}>
        {isLarge
          ? "Back to the human body"
          : `Try ${LARGE.toLocaleString("en")} made-up nodes`}
      </button>
    </div>
    <h3>What to try</h3>
    <ul class="try">
      <li>
        A click or a tap selects a node, and a double one shows what it is
        joined to. A secondary click or a long press opens its menu.
      </li>
      <li>
        With the mouse drag a node, or the background. The wheel zooms with Ctrl
        or Cmd held, and two fingers do on a phone, so that the page still
        scrolls.
      </li>
      <li>
        With the keyboard go into the drawing with Tab, and from node to node
        with the arrow keys. Open “Graph as text” below it to read all of it.
      </li>
      <li>Press a type below the drawing to hide it.</li>
    </ul>
    <p class="quiet">
      The words of the human body were written by hand for this page and are no
      medical reference.
    </p>
  </section>

  <section aria-labelledby="why">
    <h2 id="why">Why SvelteKG</h2>
    <p>
      A drawing library puts dots and lines on a canvas. What people need to
      work with a graph is still yours to build: names that can be read, a
      search, a legend, a menu, a way in for those who use a keyboard or a
      screen reader. SvelteKG is that part, as Svelte components.
    </p>
    <ul class="cards">
      {#each reasons as [title, text] (title)}
        <li><strong>{title}</strong> {text}</li>
      {/each}
    </ul>
  </section>

  <section id="start" aria-labelledby="start-title">
    <h2 id="start-title">Get started</h2>
    <p>Install the package. It needs Svelte 5.59.2 or a later Svelte 5.</p>
    <pre class="install"><code>npm install {PACKAGE}</code></pre>
    <p>A first graph:</p>
    <pre
      class="code example">{#each startCode.tokens as [text, name], t (t)}{#if name}<span
            class={name}>{text}</span
          >{:else}{text}{/if}{/each}</pre>
    <p>
      The <a href={doc("docs/guide.md")}>guide to data, styles and state</a> goes
      on from here.
    </p>
  </section>

  <section aria-labelledby="table">
    <h2 id="table">A graph beside a table</h2>
    <p>
      Select a part in the table or in the graph, and it is selected in both.
      The link is optional, and it is made by the application: the table is
      plain HTML, not part of SvelteKG, and no other package is needed. See
      <a href="{doc('docs/guide.md')}#beside-a-table">how to link a table</a>.
    </p>
    <TableExample />
  </section>

  <section aria-labelledby="lines">
    <h2 id="lines">Lines that go the way you choose</h2>
    <p>
      One field of a style says how a line runs, for all edges, by their type or
      one by one. Here the application has placed the boxes. Drag one: its lines
      follow, and leave it at the side that faces the other box. See
      <a href="{doc('docs/guide.md')}#the-way-of-a-line">the way of a line</a>.
    </p>
    <LineWays />
  </section>

  <section aria-labelledby="else">
    <h2 id="else">When to take something else</h2>
    <p>
      SvelteKG shows a graph of a few thousand nodes. It does not edit one, and
      its nodes are shapes with a label, not components of yours.
    </p>
    <ul class="cards">
      {#each others as { name, home, says, when } (name)}
        <li>
          <a href={home}>{name}</a>
          <span>{says}</span>
          <strong>{when}</strong>
        </li>
      {/each}
    </ul>
    <p class="quiet">
      As their own pages said on 27 December 2026. They change: look there.
    </p>
  </section>

  <section aria-labelledby="before">
    <h2 id="before">Before you start</h2>
    <ul>
      <li>
        It supports Chrome and Edge 114, Firefox 128 and Safari 17 or later. The
        tests run the current Chromium, Firefox and WebKit.
      </li>
      <li>
        Hiding is no protection. The browser gets all the data you hand in, and
        what your framework sends along, as SvelteKit does with what a load
        function answers, stands whole in the page's source.
      </li>
      <li>
        Before 1.0 a minor version may change the interface. Of screen readers
        only VoiceOver on a Mac was tried, not NVDA or JAWS.
      </li>
    </ul>
    <p>
      All known limits are in the
      <a href={doc("CHANGELOG.md")}>list of changes</a>. The
      <a href={doc("docs/guide.md")}>guide</a> covers data, styles, layouts and state.
    </p>
  </section>

  <section aria-labelledby="source">
    <h2 id="source">The code of the big example</h2>
    <p>
      This page runs under <code>default-src 'self'</code> without an exception.
    </p>
    <Tabs labelledby="source" {tabs} />
  </section>
</main>

<footer>
  <nav aria-label="Project">
    <a href={REPOSITORY}>SvelteKG on GitHub</a>
    <a href="https://www.npmjs.com/package/@coding_doc/sveltekg">On npm</a>
    <a href={doc("docs/guide.md")}>Guide</a>
    <a href={doc("docs/api/README.md")}>API reference</a>
    <a href={doc("CHANGELOG.md")}>Changelog</a>
    <a href={doc("CONTRIBUTING.md")}>Contributing</a>
    <a href={doc("SECURITY.md")}>Security</a>
    <a href={doc("LICENSE")}>Licence</a>
  </nav>
</footer>
