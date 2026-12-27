---
"@coding_doc/sveltekg": minor
---

A colour can be a pair, `{ light: "#1d4ed8", dark: "#93c5fd" }`, wherever a style takes one: for all, by type, in a rule, at an end of a scale, in `states`, and in what `nodeStyle` and `edgeStyle` answer. Which one is drawn goes by what the drawing stands on, also when that changes while the graph is there, and the legend and the map follow.

What changes for you:

- **A drawing that lets the page through,** as with `--skg-drawing: transparent`, is taken for dark where its labels are light. Until now edges, and nodes that are hovered or muted, looked there as on a light page, and were hard to see on a dark one.
- **A thin dark drawing over a light page,** as `rgba(0, 0, 0, 0.3)`, is taken for light, as it looks. Until now it was taken for dark.
- **Pills** on a middle grey or a strong colour, as `#3b82f6`, are tinted as on a dark page, like all else there. In 0.3.0 they were tinted as on a light one.
- **In TypeScript** `color` and `borderColor` of `NodeStyle` and `color` of `EdgeStyle` have the new type `GraphColor`, a text or a pair. Who gives styles notices nothing. Who reads a colour out of a `NodeStyle` of their own gets a type error, and says there which of the two is meant.
