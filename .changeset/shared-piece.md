---
"@coding_doc/sveltekg": minor
---

**Lines of different looks that leave a box together are plain as long as they run together**

- Before: Where several lines leave a box at the same side, they have a first piece in common. The line that was drawn last gave it its colour, so one red line among blue ones made the whole piece red.
- Now: Where such lines differ in colour or dashes, the piece in common is solid and has the plain colour of edges: that of `graphStyle.edge`, or the package's own. Each line has its own look from where it parts from those that look different. The same holds where lines come to a box together. Arrow heads and the strokes of `mark: "struck"` keep the look of their line, and a line that is hovered, pointed at or selected is seen in one look from end to end.
- Who notices: Readers of a `hierarchy` with boxes whose edges have several types. Graphs without a box, and boxes whose lines all look alike, are drawn as before.
- What to do: Nothing. To choose the colour of these pieces, set `graphStyle.edge.color`. With a colour that is not seen, as `#00000000`, there are none, and the line drawn last is on top as before.
