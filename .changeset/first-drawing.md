---
"@coding_doc/sveltekg": minor
---

`GraphView` draws its nodes, labels and directed edges with sigma 4 (WebGL2), loaded in the browser only, so a server render works. Under the drawing, "Graph as text" lists the nodes and their edges. `onNodeClick` hands over the node that was clicked, `messages` replaces the component's words (and the earlier `emptyMessage`), and the token `--skg-height` sets the drawing's height.
