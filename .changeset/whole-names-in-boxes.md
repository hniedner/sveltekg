---
"@coding_doc/sveltekg": minor
---

**A name stands whole in its box**

- Before: A name had at most three lines in a box, and what was over was cut with "…", as was each word wider than a line.
- Now: The box has as many lines as its name needs, for names of up to 1,000 characters. A word wider than a line continues on the next line: it is broken after a "/" or "-" if one fits on the line, else between two characters. The new field `maxLines` of `box` limits the lines of the name, from 1 to 50; what is over is then cut with "…" on the last line.
- Who notices: Readers of a graph with boxes whose names were cut: these boxes are higher now. In layouts that give boxes no room they can lie over others. The whole name no longer appears beside such a box while it is pointed at, as the box shows all of it.
- What to do: Nothing as a rule. For the former height, set `box: { maxLines: 3 }`.
