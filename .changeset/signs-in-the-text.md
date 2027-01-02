---
"@coding_doc/sveltekg": minor
---

**The graph as text shows what chooses and what goes to another entry**

- Before: The blue name of a neighbour, which goes to the neighbour's own entry in the text, could be taken for a button that chooses the node in the drawing. The arrow → that chooses an edge had no frame, and on a narrow screen it could stand on the next line, away from its name.
- Now: What has a frame chooses in the drawing: the name of a node, and now the arrow → of an edge too. What is blue and underlined goes to another entry, and a small ↓ or ↑ after it says whether that stands further down or up. The links to the end and the start of the text have these signs too. A neighbour's name and its → stay together where a line breaks. What each button does and its name for a screen reader are as before. Safari before 17.4 does not show ↓ and ↑.
- Who notices: Everybody who opens the graph as text. Also applications whose own CSS or tests reach into it: the blue button (`skg-link`) and what follows it now stand in a `span` of their own, and the edge's button (`skg-edge`) has a border, a background and round corners.
- What to do: Nothing as a rule. If your own CSS styles these buttons, look at the text once; these classes are not part of the public interface. Pictures that your tests compare have to be taken anew. The colours still come from `--skg-link`, `--skg-border`, `--skg-text` and `--skg-surface`.
