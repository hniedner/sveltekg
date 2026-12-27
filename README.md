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
Svelte components. Give it nodes and edges; what they mean, what is selected and what is hidden stays with your application.

## What you get

- **Names that can be read,** in every script. Those of nodes at rest do not lie over each other, and more appear as one
  comes closer.
- **Speed for a few thousand nodes.** On a fast Mac 2,000 are there with their names in less than half a second.
  [What it costs elsewhere](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#what-it-costs).
- **A layout that fits the data:** a hierarchy, rings, a free one by forces, and more, or
  [one of your own](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#a-layout-of-your-own).
- **A graph for everyone.** It works by keyboard and by touch, and all of it is there as text too.
- **The parts around it,** to place where you like: a search for nodes and edges, a legend, menus, an overview map, a PNG
  picture.
- **No exception in your content-security policy,** and a server render that works.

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

A node needs an `id` and a `label`, an edge the ids of its `source` and `target`; `type` selects a style. Your own fields
stay on them, and every callback hands your objects back. Next: [all parts together](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#all-parts-together).

## When to take something else

- To edit a graph, or for nodes that are components of yours: [Svelte Flow](https://svelteflow.dev/).
- For tens of thousands of nodes and more: [sigma.js](https://www.sigmajs.org/), on which SvelteKG is built.
- For algorithms on a graph as well as its picture: [Cytoscape.js](https://js.cytoscape.org/).

It goes well with a table of the same records, as [SvelteDT](https://github.com/hniedner/sveltedt) by the same author: neither
needs the other, and [your application makes the link](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#beside-a-table).

## Before you start

- It needs Svelte 5.59.2 or a later Svelte 5, and Chrome or Edge 114, Firefox 128 or Safari 17. Without WebGL2 the graph is text.
- In a page that scrolls, above all on a phone, give it `gestures="shared"`, or the page
  [does not scroll](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#state-and-events) while a finger or the wheel is over the drawing.
- Before 1.0 a minor version may change the interface. The [changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md) says what changes for you, and the known
  limits. Of screen readers it was tried with VoiceOver on a Mac alone, on a build of 22 December 2026.

## More

[Guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md) · [API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md) ·
[Changelog](https://github.com/hniedner/sveltekg/blob/main/CHANGELOG.md) · [Why it is built as it is](https://github.com/hniedner/sveltekg/tree/main/docs/decisions) ·
[Contributing](https://github.com/hniedner/sveltekg/blob/main/CONTRIBUTING.md) · [Security](https://github.com/hniedner/sveltekg/blob/main/SECURITY.md) · [MIT licence](https://github.com/hniedner/sveltekg/blob/main/LICENSE)
