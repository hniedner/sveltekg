---
"@coding_doc/sveltekg": minor
---

The graph as text can be followed and acted on: each node lists the edges that leave it and those that arrive, by relation,
and the other node is a button that goes to its entry. With `onnodeclick` a node's name is a button that clicks it. Where
there is no drawing the text is open from the start, up to 10,000 nodes and edges together, and `flyTo(id)` goes to the entry.
