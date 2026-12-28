---
"@coding_doc/sveltekg": minor
---

A view that shows the whole graph goes on showing it when nodes come or go: if some of the graph is then out of sight, or the graph is small in the view, it glides to the whole again. Until now the view stayed where it was. It still does once the user has moved it or dragged a node, or `flyTo` or `fitNodes` has moved it.
