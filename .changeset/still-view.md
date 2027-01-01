---
"@coding_doc/sveltekg": patch
---

A graph that is hidden for a while, as on a tab that is not open, keeps its view if `fitNodes` is called without any node, or `fitNodes` or `flyTo` with ids that are not there. Before, such a call showed the whole graph once the graph was seen again. And `fitNodes` after `zoomIn` or `zoomOut` on a hidden graph shows the nodes as close as they fit: the steps that were asked for before are no longer added.
