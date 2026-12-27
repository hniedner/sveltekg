---
"@coding_doc/sveltekg": minor
---

`GraphView` takes `hidden`, the same object as `GraphLegend`: nodes and edges of these types are not shown, and what the user has hidden is plain data that can be saved. `showNode` and `showEdge` go on working beside it. Where `hidden` is unclear, as with a field of another name, nothing of the graph is shown, and `ondataissue` hears of `failed-filter`.

What changes for you: nothing. If your application passes a prop `hidden` to `GraphView` already, which has done nothing until now, look at what is in it.
