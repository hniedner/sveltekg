---
"@coding_doc/sveltekg": patch
---

**A view that is sent somewhere while the graph is hidden**

- Before: After `flyTo`, `fitNodes` or `zoomIn` on a graph under `display: none`, as on a tab that is not open, the graph was at the place when it was shown, went back to the whole graph and glided there once more.
- Now: It is there from the first picture. The same holds in a panel that is still opening: once its size stays, the view is there without a second glide. Where the data, the layout or what is hidden change after the call and before the graph is shown, it still glides there from the whole graph.
- Who notices: Users of graphs on tabs and in panels.
- What to do: Nothing.
