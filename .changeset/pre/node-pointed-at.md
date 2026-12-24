---
"@coding_doc/sveltekg": minor
---

`GraphView` tells which node the user points at, by the mouse, a pen or the keyboard's focus: `onnodepoint` hears of the node, and of `undefined` when there is none. `pointedNode` draws a node as if the pointer were over it, for one that is pointed at in another view, such as a table. Nodes that only pass under a mouse at rest, while the view or a layout moves, no longer look hovered.
