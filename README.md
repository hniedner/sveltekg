# SvelteKG

[![npm](https://img.shields.io/npm/v/@coding_doc/sveltekg)](https://www.npmjs.com/package/@coding_doc/sveltekg)
[![CI](https://github.com/hniedner/sveltekg/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hniedner/sveltekg/actions/workflows/ci.yml)
[![MIT licence](https://img.shields.io/npm/l/@coding_doc/sveltekg)](https://github.com/hniedner/sveltekg/blob/main/LICENSE)

A graph view for Svelte 5: it draws knowledge graphs, ontologies and terminologies, and lets people search them, walk through
them and read them as text.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/hniedner/sveltekg/main/docs/images/page-dark.webp">
  <img alt="A page with SvelteKG: a search and a choice of layouts, below them the human body as a graph of labelled nodes in rings, joined by arrows, with an overview map, and a legend of the types" src="https://raw.githubusercontent.com/hniedner/sveltekg/main/docs/images/page-light.webp">
</picture>

## Why

A drawing library puts dots and lines on a canvas. What people need to work with a graph is still yours to build: names that
can be read, a search, a legend, a menu, a way in for those who use a keyboard or a screen reader. SvelteKG is that part, as
Svelte components. You give it nodes and edges, and your application keeps the say over what is selected and what is hidden.

## What you get

- **Names that can be read,** written by the browser, so in any script it can write. They do not cover each other, and more of
  them appear as one zooms in. Only the name of a node that is pointed at, selected, in the spotlight or reached by keyboard may lie over others.
- **Speed for a few thousand nodes.** On a fast Mac the first picture of 2,000 takes less than half a second.
  With Vite, the plugin `shortShaders()` from `@coding_doc/sveltekg/vite` saves your visitors about 15 kB of loading.
  [Measurements, size and the plugin](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#what-it-costs).
- **A layout that fits the data:** a hierarchy, rings, one by forces, and more, or
  [your own](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#a-layout-of-your-own).
- **More than a picture.** The drawing works [by keyboard](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#keyboard-and-text) and by touch, and below it the
  whole graph can be opened as text, for a screen reader too.
- **The parts around it,** to place where you like: a search for nodes and edges, a legend, menus, an overview map, a PNG
  picture.
- **A strict content-security policy can stay:** `default-src 'self'` is enough. A page rendered by a server has the graph as text, up to 5,000 nodes
  and edges together, or fewer with long names.

## Start

```sh
npm install @coding_doc/sveltekg
```

```svelte
<script>
  import { GraphView } from "@coding_doc/sveltekg";
  import "@coding_doc/sveltekg/styles.css";

  const nodes = [
    { id: "heart", label: "Heart", type: "organ" },
    { id: "valve", label: "Heart valve", type: "part" },
    { id: "chest", label: "Chest", type: "region" },
  ];
  const edges = [
    { source: "valve", target: "heart", type: "part of" },
    { source: "heart", target: "chest", type: "located in" },
  ];
</script>

<GraphView {nodes} {edges} label="Anatomy" />
```

A node needs an `id` and a `label`, an edge the ids of its `source` and `target`. The drawing is as wide as what it stands in and
24rem high, unless you set `--skg-height`. A click selects nothing by itself: it hands your own object to your application, which
passes in what is selected. [All parts together](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#all-parts-together) shows that, with a search, a legend and colours
by `type`.

## When to take something else

- To edit a graph, or for nodes that are components of yours: [Svelte Flow](https://svelteflow.dev/).
- For tens of thousands of nodes and more: [sigma.js](https://www.sigmajs.org/) itself. SvelteKG draws with it, but its names,
  layouts and text are made for a few thousand.
- For algorithms on a graph as well as its picture: [Cytoscape.js](https://js.cytoscape.org/).

A table of the same records goes well with it, for example [SvelteDT](https://github.com/hniedner/sveltedt) by the same author.
Neither needs the other: [your application makes the link](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#beside-a-table).

## Before you start

- It needs Svelte 5.59.2 or a later Svelte 5, and Chrome or Edge 114, Firefox 128 or Safari 17. Without WebGL2 the graph is text.
- In a page that scrolls, above all on a phone, give it `gestures="shared"`, or the page
  [does not scroll](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#state-and-events) while a finger or the wheel is over the drawing.
- Hiding is no protection. The browser gets all the data you hand in, and what your framework sends along, as SvelteKit does with
  what `load` answers, stands whole in the page's source. [Hand over only what the visitor may read](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#content-security-policy-and-server-render).
- Before 1.0 a minor version may change the interface. The [changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md) says what changes for you, and the known
  limits. The only screen reader it was tried with is VoiceOver on a Mac, on a build of 22 December 2026.

## More

[Guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md) · [API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md) ·
[Changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md) · [Why it is built as it is](https://github.com/hniedner/sveltekg/tree/main/docs/decisions) ·
[Contributing](https://github.com/hniedner/sveltekg/blob/main/CONTRIBUTING.md) · [Security](https://github.com/hniedner/sveltekg/blob/main/SECURITY.md) · [MIT licence](https://github.com/hniedner/sveltekg/blob/main/LICENSE)
