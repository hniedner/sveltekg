---
"@coding_doc/sveltekg": minor
---

A node with many edges that lead away from it is now drawn with its neighbours in columns, where far more of their names have room.

- Before: Without `hierarchyTypes`, the `radial` layout, which `auto` chooses for one node and its surroundings, put up to 40 nodes that the middle leads to in one long row above it. Most views have no room for the names of such a row, and many were left out. The row could also push the other neighbours into a single column where two would have had room.
- Now: Where the row has no room for its names, its nodes stand in the two columns beside it, as they did before when their edges led to the middle. Where the row leaves too little room for two columns, up to eight nodes stay above the middle in a single column, as before, as long as the view is high enough for all its rows; otherwise they stand in the two columns. Where a view has room for a single column only, more than eight of them stand below the middle with the others. A few parents so stay above the middle nearly always. When a graph grows until its row is too long, the row goes into the columns once, the other nodes keep their side and order, and the graph is shown whole. The nodes stay there when the graph shrinks again, until it is laid out anew.
- Who notices: Readers of a `radial` graph, also one that `auto` chose, whose middle leads to several nodes, and where the application names no `hierarchyTypes`. Graphs with `hierarchyTypes` look as before.
- What to do: Nothing as a rule. To keep what the middle leads to above it, name the types of those edges in `layoutOptions.hierarchyTypes`. An edge without a type has the empty text as its type.
- Known limits: In a low view with very many neighbours the columns are so dense that fewer names show than with the row; more height brings them back. New nodes that come between those of a row can stand close together there, with some names left out, until the graph is laid out anew.
