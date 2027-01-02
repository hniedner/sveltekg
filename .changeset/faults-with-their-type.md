---
"@coding_doc/sveltekg": minor
---

**A fault in the style of a type is told with the type**

- Before: A value that cannot be used in `graphStyle.nodeTypes` or `graphStyle.edgeTypes`, as the colour `"red"`, was told to `ondataissue` with the name of the field alone, as `color`. Nothing said which type it was, and the same value in two types was told once.
- Now: The `field` of the issue names the place, as `nodeTypes.organ.color` or `edgeTypes.part_of.width`, as it already did for a `box`. The same value in two types is told for each of them. The warning in the console of a development build says the same. What is told of `node`, `edge` and `states`, and of what `nodeStyle` and `edgeStyle` answer, keeps the name of the field alone.
- Who notices: An application whose `ondataissue` compares the `field` of an `unusable-style`, as with `field === "color"`, or counts the issues. The drawing does not change.
- What to do: Nothing as a rule. Where you compare `field`, look at its end too: `field === "color" || field.endsWith(".color")`. That also finds the colours in rules. The name of a type may hold any text, so show `field` as text.
