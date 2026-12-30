---
"@coding_doc/sveltekg": minor
---

**Lines that are chosen, pointed at and clicked**

- Before: Only a node could be selected, pointed at and clicked. A line showed its name while the pointer was on it, and edges that were alike in their ends, type and label were one line.
- Now: An edge may have an `id`, a text or a number. `selectedEdges` draws the chosen lines over the others with their names, `pointedEdge` makes one look hovered, `onedgeclick` hears of a click or tap on a line and `onedgepoint` of the line under the mouse or a pen. With `onedgeclick` each edge has a button in the graph as text. `graphStyle.states.edge.selected` is the look of a chosen line. Two edges that differ in their `id` alone are two lines. `ondataissue` can tell `unusable-edge-id` and `duplicate-edge-id`.
- Who notices: Pages that use one of these, and pages whose edges already have a field `id`: edges that differ in it alone are now drawn and found as two, and a repeated or unusable `id` is told to `ondataissue` (in a development build without it, as a warning in the console). In TypeScript, an application whose edges have an `id` of another type than a text gets a type error. A `switch` over every kind of `DataIssue` has two more kinds, and `messages` a new one, `edge`.
- What to do: Nothing if your edges have no `id`. If theirs means something else or has another type, hand over edges without that field, or give it another name.
