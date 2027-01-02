---
"@coding_doc/sveltekg": patch
---

What you ask for with `flyTo`, `fitNodes`, `zoomIn` or `zoomOut` while the graph is hidden, or while your own layout function has not answered yet, is no longer lost or done in the wrong order when another call names nodes that are not there. Once the graph can be seen, the view goes to the last nodes you asked for that are in the graph by then, and then takes the zoom steps. In a graph that is seen, too, a call for nodes that are not there no longer takes back one made just before it: `flyTo("d")` and at once `flyTo("x")`, where there is no `x`, goes to `d`.
