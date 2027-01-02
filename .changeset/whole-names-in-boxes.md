---
"@coding_doc/sveltekg": minor
---

**A name stands whole in its box**

- Before: A name had at most three lines in a box, and what was over was cut with "…", as was each word wider than a line.
- Now: The box has as many lines as its name needs, for names of up to 1,000 characters. A word that is wider than a line goes on on the next one, after a "/" or "-" where it has one there. The new field `maxLines` of `box` limits the lines of the name, from 1 to 50; what is over is then cut with "…" on the last line.
- Who notices: Readers of a graph with boxes whose names were cut: these boxes are higher now. In layouts that give boxes no room they can lie over others.
- What to do: Nothing as a rule. For the former height, set `box: { maxLines: 3 }`.
