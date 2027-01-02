---
"@coding_doc/sveltekg": minor
---

**You can choose the way of a line**

- New: `path` in the style of edges is `"straight"`, `"curved"`, `"horizontal"` or `"vertical"`. The last two leave a node at the middle of the side that faces the other one and come to that one in the same way, as the lines between boxes in a `hierarchy` do. That now works with a layout of your own too. `path` can be said for all edges, by type, by a rule and by `edgeStyle`, and a saved look keeps it.
- Where nothing is said, every line runs as before.
- A chosen way goes before that of the layout, and round no node: only `hierarchy` keeps its own lines clear of other boxes.
- `curved: true` still works and is the same as `path: "curved"`. It is marked as deprecated; where both are said, `path` counts.
