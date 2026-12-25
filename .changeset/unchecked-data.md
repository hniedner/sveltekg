---
"@coding_doc/sveltekg": minor
---

Data that nobody has checked no longer take the graph away. `ondataissue` hears of three more kinds, which a `switch` over `kind` may want to name: `unusable-node` and `unusable-edge` for a record that is no object, has no id that is a text or a number, or a field of which no text can be made, which is left out, and `failed-style` for a node or edge for which `nodeStyle` or `edgeStyle` threw, which has the next lower style. A `size`, `borderWidth` or `width` under 0.01 pixels or over 1,000 is not used, and told; `borderWidth` and `width` can still be 0. A `layout` that is no layout's name, as from an address, is taken for `auto`, as is an unknown `direction`; `null` in `layoutOptions` counts for nothing, as does what is no list in `hierarchyTypes` or `center`. A layout function gets arrays of its own: one that sorted them gave nodes each other's colours.

A name with a character that turns the direction of reading no longer turns the id beside it in `GraphSearch` or the names after it in the text. Labels that look the same have their ids in the search, also where they differ in characters that are not seen or in how an accent is made up. Of several nodes with one id the search finds the one that is drawn. An edge whose label shows nothing is named by its type in the text. `flyTo` goes to a node whose id is a number too.

`GraphLegend` takes types that read alike, as `1` and `"1"`, which kept the page from starting, and a list of tens of thousands no longer holds up the page or the server. Of the words in `typeLabels` the first 200 letters are used.

Where the items of an open `GraphMenu`, the matches of `GraphSearch` or the links in the text change, what has the focus or is pressed stays what it was: before, Enter or the release of the mouse chose what had come to its place. Where the item with the focus goes, the menu itself has it, and Enter chooses nothing. A finger that rests on an edge that goes meanwhile asks for no menu, and the button on the current node names none that is hidden, also while the browser has taken the drawing away.
