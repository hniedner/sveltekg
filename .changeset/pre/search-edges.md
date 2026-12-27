---
"@coding_doc/sveltekg": minor
---

`GraphSearch` finds edges too, and every match can be reached. Give it `edges` and `onchooseedge`, and with `typeLabels` the words for their types: a query finds an edge by its label, its type, or a piece of the whole line, as "part of hea". Nodes and edges stand under headings of their own, each with its count. Where there are more matches than are shown, the last entry shows more. Page Up and Page Down go ten entries.

What changes for you:

- **`limit`** is how many matches are shown at first, and no longer the most there can be: "Show … more" follows. It shows also without edges. Who counts the options in a test finds one more. For a list that ends at ten, search with `findNodes`, which has not changed.
- **The list of matches** is a `div` with a `ul` in it, where it was a `ul`: look at rules of your own for `.skg-options`.
- **`messages` of `GraphSearch`** have six new words: `labelWithEdges`, `nodes`, `edges`, `countEdges`, `more` and `noneWithEdges`. Who gives only some words, as the type of the prop allows, has the English ones for the new: add `more` to a translation at once, and the others with the edges. Who builds a whole `GraphSearchMessages` gets a type error until all are there.
