# 005: Colours for the code on the demo page

Evaluated 2026-12-26.

- **Need:** the demo page shows its own source with colours that can be read on a light and on a dark page, under
  `default-src 'self'; script-src 'self'; style-src 'self'`: no style attribute, and no highlighter to be loaded.
- **Candidates:** Shiki, whose tokens can be had at build time with both themes in one pass; Prism and highlight.js, which
  give classes, with a grammar for Svelte only from other packages; no colours.
- **Decision:** `shiki` 4.6.1 (MIT, published 7 December 2026), pinned, a development dependency of `site/` alone.
  `site/demo/highlight.ts` makes tokens and a stylesheet of the file while the page is built. SvelteDT's site does the same.
- **Security:** nothing of it reaches the package or the page, which gets text and classes. It reads the demo's own files only.
- **Leaving it:** delete `site/demo/highlight.ts` and `code-colours.css`, and import the sources with Vite's `?raw`.
