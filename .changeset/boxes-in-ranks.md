---
"@coding_doc/sveltekg": minor
---

**Boxes in a `hierarchy` from left to right have their room**

- Before: The built-in layouts gave boxes no room. In a `hierarchy` they could touch or overlap, lines could run behind them, and the heads of short arrows before a wide box were drawn out.
- Now: With `direction: "LR"` or `"RL"` no two boxes overlap. Every line leaves a box at the middle of its side and comes to the next box at the middle of its side, and none runs behind another box. A line between two boxes of the same rank uses their left sides and runs before the rank. The nodes under the same one stand in the order of your data, also where there are many of them, as long as no lines cross for it. In a view too narrow for two ranks beside each other, as on a phone, `direction: "TB"` and `"BT"` put all boxes into one column with the lines beside them. When a box gets another size, as with another name or font, the others make room.
- Who notices: Applications with `box` in `graphStyle.nodeTypes` and the `hierarchy` layout, also where `auto` chose it. Graphs without a box look as before.
- What to do: Nothing. The picture can be higher than before: set `height="content"`, or `--skg-height` by the number of your nodes. In a view with room for two ranks, `"TB"` and `"BT"` still give boxes no room.

A line in a `hierarchy` could have a small gap where it runs level into its target. It has none now.
