---
"@coding_doc/sveltekg": patch
---

Small faults that readers can meet in daily use:

- Where new data leave only one node of the graph, that node stands in the middle of the view. Before, the view could stay where it was after zooming or `flyTo`, and show nothing.
- A node that is only clicked is no longer held to its place when the mouse moves by up to 3 pixels during the click. Before, it kept that place as the graph grew, and a new node could lie on it.
- Two fingers zoom the view, also where the first of them stands on a node, as long as it has not moved before the second comes down. Before, they dragged the node.
- The name of a loop whose node stands at the upper or right edge of the view keeps off the node where there is room to its right or above it.
- In the graph as text, the words that say that an edge is selected no longer squeeze a neighbour's name on a narrow screen. This was so only with `selectedEdges` and without `onedgeclick`.
- In a drawing that is exactly 80 pixels high, `radial` no longer spoils the places of the nodes.
- The guide says that `labels="off"` leaves the text in boxes, and that more than 40 nodes that rank above the middle of a `radial` graph stand beside it.
