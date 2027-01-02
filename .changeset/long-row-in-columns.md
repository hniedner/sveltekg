---
"@coding_doc/sveltekg": minor
---

A node with many edges that lead away from it is now drawn with its neighbours in columns, so that all their names can be read.

- Before: Without `hierarchyTypes`, the `radial` layout, which `auto` chooses for one node and its surroundings, put up to 40 nodes that the middle leads to in one long row above it. A view of ordinary width had no room for that row, and many names were left out. On a phone, 20 neighbours showed 5 of 21 names.
- Now: Where such a row would be wider than the view, the nodes stand in the columns at both sides, as they did before when their edges led to the middle. In a narrow view they stand in the single column, up to eight of them above the middle, and more of them below it. A few parents stay in their row above the middle. A graph that grows or shrinks by one node keeps the picture it has.
- Who notices: Readers of a `radial` graph, also one that `auto` chose, whose middle leads to more nodes than one row has room for, and where the application names no `hierarchyTypes`. With names of about 17 letters, these are more than 8 nodes in a view 1,200 pixels wide, and more than 3 on a phone. Graphs with `hierarchyTypes` look as before.
- What to do: Nothing as a rule. To keep the row, name the types of its edges in `layoutOptions.hierarchyTypes`. An edge without a type has the empty text as its type.
