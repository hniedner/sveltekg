---
"@coding_doc/sveltekg": minor
---

Data that nobody has checked no longer take the graph away. `ondataissue` hears of three more kinds, which a `switch` over `kind` may want to name: `unusable-node` and `unusable-edge` for a record that is no object, has no id or a field of which no text can be made, which is left out, and `failed-style` for a node or edge for which `nodeStyle` or `edgeStyle` threw, which has the next lower style. A `size`, `borderWidth` or `width` under 0.01 pixels or over 1,000 is not used, and told; `borderWidth` and `width` can still be 0. A `layout` that is no layout's name, as from an address, is taken for `auto`, as is an unknown `direction`; `null` in `layoutOptions` counts for nothing, as does what is no list in `hierarchyTypes` or `center`. A layout function gets arrays of its own: one that sorted them gave nodes each other's colours.

A name with a character that turns the direction of reading no longer turns the id beside it in `GraphSearch` or the names after it in the text. Labels that look the same have their ids in the search, also where they differ in characters that are not seen.
