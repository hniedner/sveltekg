---
"@coding_doc/sveltekg": minor
---

**Nodes as boxes with their names inside**

- Before: Every node was a small shape with its name beside it, and a layout of your own knew nothing of sizes.
- Now: `graphStyle.nodeTypes[type].box` makes the nodes of a type boxes with their names inside, with `maxWidth`, `textColor` and, by `noteBy`, a second text under the name. A graph with a box is drawn to scale: all of it grows and shrinks as you zoom, and it is shown whole at 1:1 at most. A layout of your own gets a third argument, `room`, with the size of each node and of the view. `readLook` and `writeLook` keep a box. The built-in layouts draw boxes but give them no room. Where the whole graph is seen, boxes keep clear of the graph's own buttons, unless the view is too low for that.
- Who notices: Those who set a `box`. Every page with a graph fetches about 2.7 kB more (compressed), and one whose graph has a box about 2.6 kB more on top of that. In TypeScript, code that itself calls a value of the type `LayoutFunction`, as a layout that builds on another one does, now gets a type error. A layout with one or two parameters stays valid.
- What to do: Nothing without boxes. Where you call a `LayoutFunction` yourself, pass your third argument on: `(data, options, room) => other(data, options, room)`.
