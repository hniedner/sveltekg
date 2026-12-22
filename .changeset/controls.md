---
"@coding_doc/sveltekg": minor
---

Buttons over the drawing zoom in and out and show the whole graph; `controls={false}` removes them. `zoomIn()` and `zoomOut()` do the same through `bind:this`. The view goes no more than 20 times closer and 4 times further than the whole graph. The package's parts follow the page's `color-scheme`, and the drawing's surface is the token `--skg-drawing`.
