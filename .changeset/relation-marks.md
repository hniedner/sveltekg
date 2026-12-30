---
"@coding_doc/sveltekg": minor
---

**Relations that do not hold can look so**

- Before: A relation that says what does not hold, as "does not have the finding", was told apart from the others by its colour, width or dashes alone.
- Now: `graphStyle.edgeTypes[type].mark: "struck"` draws two short slanted strokes across each line of that type near its arrow head, in the drawing, its pictures by `toPng` and the legend. `readLook` and `writeLook` keep it. The package adds no words: the name of the relation must itself say "not".
- Who notices: Those who set a `mark`. Every page with a graph fetches about 2 kB more (compressed), in one file more with the drawing.
- What to do: Nothing. For a relation that does not hold, name it so with `typeLabels`, and then add the mark.
