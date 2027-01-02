---
"@coding_doc/sveltekg": patch
---

**The warning about an edge whose nodes seem to be there**

- Before: With numbers as ids in the nodes, as `1` and `2`, and texts in the edges, as `"1"` and `"2"`, no edge was drawn, and the warning in the console said `the edge from "1" to "2" lacks a node.` although both nodes seemed to be there.
- Now: The edges are still not drawn, for a number and a text are two different ids. But the warning says so: `There is a node with the id 1, not "1"`, and what to do. Warnings write a number without quotes, also as the id of a node and as a value in a style.
- Who notices: Developers who read the warnings of a development build. What `ondataissue` is given looks as before, and a production build writes no warnings.
- What to do: Nothing. If you see this warning, write the ids the same way in the nodes and the edges, for example with `String(id)` in both.
