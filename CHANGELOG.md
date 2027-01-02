# @coding_doc/sveltekg

## 0.7.0

A node with many edges that lead away from it now shows far more of its neighbours' names, and the graph as text shows at a glance what each of its names does. **Some pictures change without a change of yours:** see the first two points. Update from 0.6.0 as usual; no change of your code is needed.

### What changes for you

**A long row above the middle goes into the columns**

- Before: Without `hierarchyTypes`, the `radial` layout, which `auto` chooses for one node and its surroundings, put up to 40 nodes that the middle leads to (by edges whose `source` is the middle) in one long row above it. Most views have no room for the names of such a row, and many were left out.
- Now: Where the row has no room for its names, its nodes stand in the two columns beside the middle, as they did before when their edges led to the middle. A few of them stay above the middle nearly always. Where a view has room for a single column only, as on a phone, up to eight stay above the middle, and more than eight stand below it with the others. Where the columns would be very crowded, the former picture stays.
- When a graph grows until its row is too long, the row goes into the columns once, shared between both sides. The other nodes keep their side, and those joined directly to the middle also keep their order. On a phone the picture can change twice: first the row becomes steps above the middle, and with more than eight nodes these go below it. The graph is shown whole, also where the user has moved the view before. The nodes stay in the columns when the graph shrinks again, until it is laid out anew.
- Who notices: Readers of a `radial` graph, also one that `auto` chose, whose middle leads to several nodes, and where the application names no `hierarchyTypes`.
- What to do: If you draw a hierarchy with `radial` and its edges lead from child to parent, name their types in `layoutOptions.hierarchyTypes`, for example `["is_a"]`: the parents then stay above the middle as before, also where many of their names have no room. This holds for up to 40 nodes above the middle, unless even more other nodes hang on these alone. An edge without a type has the empty text as its type. Otherwise there is nothing to do.

**Names of neighbours that are joined both ways**

- Before: In a single column, as on a phone, the second of two lines between the same nodes ran where the names stand, and nearly all names were left out.
- Now: Both lines run at the left, and the names are shown.
- Who notices: Readers of a `radial` graph in a narrow view, with `hierarchyTypes` too.
- What to do: Nothing.

**The graph as text shows what chooses and what goes to another entry**

- Before: The blue name of a neighbour, which goes to the neighbour's own entry in the text, could be taken for a button that chooses the node in the drawing. The arrow → that chooses an edge had no frame, and on a narrow screen it could stand on the next line, away from its name.
- Now: What has a frame chooses in the drawing: the name of a node, and now the arrow → of an edge too. What is blue and underlined goes to another entry, and a small ↓ or ↑ after it says whether that stands further down or up. The links to the end and the start of the text have these signs too. A neighbour's name and its → stay together where a line breaks. What each button does and its name for a screen reader are as before. Safari before 17.4 does not show ↓ and ↑.
- Who notices: Everybody who opens the graph as text. Also applications whose own CSS or tests reach into it: the blue button (`skg-link`) and what follows it now stand in a `span` of their own, and the edge's button (`skg-edge`) has a border, a background and round corners.
- What to do: Nothing as a rule. If your own CSS styles these buttons, look at the text once; these classes are not part of the public interface. Pictures that your tests compare have to be taken anew. The colours still come from `--skg-link`, `--skg-border`, `--skg-text` and `--skg-surface`.

**A fault in the style of a type is told with the type**

- Before: A value that cannot be used in `graphStyle.nodeTypes` or `graphStyle.edgeTypes`, as the colour `"red"`, was told to `ondataissue` with the name of the field alone, as `color`. Nothing said which type it was, and the same value in two types was told once.
- Now: The `field` of the issue names the place, as `nodeTypes.organ.color` or `edgeTypes.part_of.width`, as it already did for a `box`. The same value in two types is told for each of them. The warning in the console of a development build says the same. What is told of `node`, `edge` and `states`, and of what `nodeStyle` and `edgeStyle` answer, keeps the name of the field alone.
- Who notices: An application whose `ondataissue` compares the `field` of an `unusable-style`, as with `field === "color"`, or counts the issues. The drawing does not change.
- What to do: Nothing as a rule. Where you compare `field`, look at its end too: `field === "color" || field.endsWith(".color")`. That also finds the colours in rules. The name of a type may hold any text, so show `field` as text.

### Repaired

- What you ask for with `flyTo`, `fitNodes`, `zoomIn` or `zoomOut` while the graph is hidden, or while your own layout function has not answered yet, is no longer lost or done in the wrong order when another call names nodes that are not there. Once the graph can be seen, the view goes to the last nodes you asked for that have come into the graph, and then takes the zoom steps. In a graph that is seen, too, a call for nodes that are not there no longer takes back one made just before it: `flyTo("d")` and at once `flyTo("x")`, where there is no `x`, goes to `d`.
- For users who prefer reduced motion, and where a browser says that it draws without a graphics card (Firefox does not say so), the view stands still when a drag is let go, and a double click or double tap zooms at once. Before, the view glided on for a moment. Only the wheel still makes it glide for up to a quarter of a second. For all others nothing changes.
- The name of a chosen loop, or of the one that the pointer is over, no longer covers its node where the loop is small: it stands just beyond the tip of the loop, or else to the right of the node or above it. It covers the node only if none of these places is free within the view, or in graphs of more than 5,000 edges. The name of a line between two nodes on the same point keeps off them too.
- With numbers as ids in the nodes, as `1`, and texts in the edges, as `"1"`, no edge is drawn, for these are two different ids. Without `ondataissue`, the warning of a development build now says so, and that the ids have to be written the same way in both; `String(id)` in the nodes and the edges does that. Before, it said only that the edge lacks a node.
- Where new data leave only one node of the graph, that node stands in the middle of the view. Before, the view could stay where it was after zooming or `flyTo`, and show nothing.
- A node that is only clicked is no longer held to its place when the mouse moves by up to 3 pixels during the click. Before, it kept that place as the graph grew, and a new node could lie on it.
- Two fingers zoom the view, also where the first of them stands on a node, as long as it has not moved before the second comes down. Before, they dragged the node.
- The name of a loop whose node stands at the upper or right edge of the view keeps off the node where there is room to its right or above it.
- In the graph as text, the words that say that an edge is selected no longer squeeze a neighbour's name on a narrow screen. This was so only with `selectedEdges` and without `onedgeclick`.
- In a drawing that is exactly 80 pixels high, `radial` no longer spoils the places of the nodes.
- The README and the description of `size` say when nodes are drawn smaller than their size, when a server's page has no text of a large graph, and how to load about 15 kB less.
- The guide says that `labels="off"` leaves the text in boxes, and that more than 40 nodes that rank above the middle of a `radial` graph stand beside it.

### Known limits

- Those of 0.6.0 still hold.
- A page with a graph loads 1 to 1.5 kB more than with 0.6.0, compressed.
- Once the long row of a growing graph has gone into the columns, new neighbours with the same type of edge all join the same side. In a low view, or from about 35 neighbours on, one more node can then leave many names without room, also more than with the row. They come back when the graph is laid out anew, for example with `relayout()`, or with more height.
- The long row, of up to 40 nodes, can still stay where the columns would show more names. On a phone this begins with about 24 nodes in the row if the drawing has its usual height of 384 pixels. In a wide view it begins with about 40, or with fewer if other neighbours lead to the middle. The graph then shows as many names as in 0.6.0. Two examples with short names in letters of 16 pixels: in a drawing of 800 by 384 pixels, a row of 40 shows 18 of 41 names, the middle's among them, where the columns would show all. In one of 390 by 384 pixels, a row of 24 shows 9 of 25, where the column would show 13. `hierarchyTypes: []` in `layoutOptions` always puts the row into the columns. Use it where you see this, as it also does so with a short row and can show fewer names elsewhere. On a phone more height helps too.
- A node that the user has dragged stays where it is when the long row goes into the columns, and can stand so close to another node that one of them has no name. `relayout()` lays it out anew with the others.
- On a phone, in `radial`, neighbours on which many other nodes hang can be the only ones without a name, for example where 9 and 12 nodes hang on two of ten neighbours. They are named when the view comes closer. This was so in 0.6.0 too where edges lead to the middle.
- If a graph is hidden while you call `flyTo` or `fitNodes`, and those nodes leave it before it is shown, the view can stand at their empty place. "Show the whole graph" or `fit()` brings the others back.
- New nodes that come between those of a row can stand close together there, with some names left out, until the graph is laid out anew.

## 0.6.0

On a phone, nodes and lines can now be chosen with a finger. The name of a chosen short line no longer hides the line, and with one line in the build an application loads about 12 kB less than with 0.5.0. Update from 0.5.0 as usual; no change of your code is needed.

### What changes for you

**A finger has room**

- Before: A finger had to meet a node or a line almost exactly.
- Now: A tap up to 22 pixels from the middle of a node chooses the nearest node. With `onedgeclick`, a tap up to about 12 pixels beside a line chooses the line. A node goes before its lines, but the middle of a line is the line's, so that a short line between two nodes can be chosen too. A long press opens the menu of the node or the line in the same way, and a finger that stays on the middle of a line opens the line's menu also without `onedgeclick`. A finger that comes down beside a node and moves still moves the view.
- Who notices: Readers on a phone or a tablet. A tap a little beside a node was a tap on the background and is now a tap on the node. So in a dense graph there is less background to tap, for example to choose nothing (`onbackgroundclick`) or to open its menu. Where you listen to `onnodedblclick`, a double tap beside a node is a double click on that node and does not zoom. The mouse works as before.
- What to do: Nothing as a rule. Where a tap on the background is the only way to choose nothing, a button for it helps on a phone.

**Names of chosen lines**

- Before: The name of a chosen line, or of the one that the pointer is over, always stood on the line. It could hide a short one.
- Now: Where the name would leave less than 16 pixels of the line to be seen at either end, it stands close beside the line, if there is room there that no node and no other line takes, and on the side without the name of a node where there is a choice. Otherwise it stands on its line as before. So do names on longer lines, and all names in a graph of more than 5,000 lines.
- Who notices: Readers of a graph whose chosen lines are short.
- What to do: Nothing.

### New

- **`shortShaders()`** from `@coding_doc/sveltekg/vite` is a plugin for the Vite config of an application. It takes the comments and indents out of the programs that the graphics card runs. The drawing then takes about 15 kB less, compressed, and the graph looks the same. Without the plugin a page with a graph loads about 2.5 kB more than with 0.5.0.

### Repaired

- A graph that is hidden for a while, as on a tab that is not open, keeps its view if `fitNodes` is called without any node, or `fitNodes` or `flyTo` with ids that are not there. Before, such a call showed the whole graph once the graph was seen again.
- `fitNodes` after `zoomIn` or `zoomOut` on a hidden graph shows the nodes as close as they fit. Before, the steps that were asked for earlier were added.
- A layout function of your own may answer with any map that can be read, also one of another frame or of another library, as `ReadonlyMap` promises. Before, only a `Map` of the same page was taken, and the graph was laid out by `force` instead.
- A node with the empty text as its id is drawn like any other in a radial graph that is folded into one column.

### Known limits

- Those of 0.5.0 still hold, except that a finger no longer has to meet a line almost exactly. In a crowded graph the name of a chosen line can still cover the line or the name of a node, and the overview map can cover a node that stands in its corner.
- Two nodes that are closer than about 24 pixels are hard to tell apart with a finger, and so is a line between them. Zoom in, or use the graph as text.
- The finger's room and the long press were tried by hand on one phone only (an iPhone 16 Pro Max), and in emulated phones otherwise.

## 0.5.0

Nodes can be boxes with their names inside, lines can be chosen and clicked, and a page loads only the layouts it uses. Update from 0.4.0 as usual; what follows says first what looks or behaves otherwise without a change of yours.

### What changes for you

**Layouts are loaded when a graph first needs them**

- Before: Every page with a graph loaded all layouts with the drawing.
- Now: `force`, `hierarchy` and `radial` are loaded when a graph first needs one, in more and smaller files. The first picture asks for its layout together with the drawing.
- Who notices: A first change to another layout takes a request. Until the answer the graph is busy: its data, filters and styles are drawn at once in the layout that drew last, what is asked of the view waits, and `onlayout` is told once the new layout is drawn. An application whose deployment removes the files of the last one: a page that is still open cannot load a layout it has not used. It goes on in the layout it has, and asks again for another layout, other options or `relayout()`.
- What to do: Nothing as a rule. Keep the files of the last deployment for a while, as for any part of an application that is loaded late.

**Edges that have a field `id`**

- Before: Edges that were alike in their ends, type and label were one line, whatever their `id`.
- Now: The `id` of an edge, a text or a number, belongs to the edge. Two edges that differ in it alone are two lines.
- Who notices: Pages whose edges already have a field `id`. More lines and more finds in the search can appear; finds that differ in their `id` alone look the same there. An `id` that cannot be used, or that stands at two different edges, is told to `ondataissue` (in a development build without it, as a warning in the console).
- What to do: If the field means something else, hand over edges without it, or give it another name.

**Types**

- Before: An edge could have an `id` of any type, a `LayoutFunction` took two arguments, and `DataIssue` had two kinds fewer.
- Now: The type of an edge's `id` is a text. A number works too, but needs a cast in TypeScript, as the `id` of a node does. A `LayoutFunction` is called with a third argument, `room`. `DataIssue` also has `unusable-edge-id` and `duplicate-edge-id`, and `messages` has a new word, `edge`.
- Who notices: In TypeScript, whose edges have an `id` that is a number or of another type; code that itself calls a value of the type `LayoutFunction`, as a layout that builds on another one does; a `switch` over every kind of `DataIssue`; and a whole `GraphViewMessages`, as for a translation. A layout with one or two parameters stays valid.
- What to do: For ids that are numbers cast the edges, or make texts of them. Pass the third argument on: `(data, options, room) => other(data, options, room)`. Add the two kinds to the `switch`, and `edge: (source, relation, target) => …` to a whole `GraphViewMessages`, where `relation` can be undefined.

**Names after a node is opened**

- Before: After nodes were added and `fitNodes` was called for them, as when a reader opens a node, some or all of the new nodes had no name although there was room.
- Now: They have their names wherever there is room. The same holds for names at the edge of the drawing or under its buttons: they come as soon as the view is a little closer than the whole graph.
- Who notices: Everybody who adds nodes to a graph and sends the view to them, or to nodes at its edge.
- What to do: Nothing. If you passed the new ids as `selected` only for their names, you can take that out.

**`radial` in a narrow view**

- Before: Where all stands in one column, as on a phone, a parent of the middle stood among the children of the middle, and looked like one of them, if two or more other nodes hung on it alone.
- Now: It stands above the middle, with its other children below it and the lines that lead from one to the next.
- Who notices: Everybody who shows `radial` on a phone or in a narrow pane with a node in the middle that has siblings.
- What to do: Nothing.

**The whole graph and lines that bend**

- Before: Where a line bends further out than all nodes, as with several edges between two nodes at the edge of the graph or with `curved`, `fit()` and a picture of the whole graph cut it off.
- Now: There is room for it, so such a graph is shown a little smaller.
- Who notices: Pages with such lines.
- What to do: Nothing.

**Zooming by the keyboard**

- Before: The keys `+` and `-` zoomed about the middle of the view, and the node that the keyboard was on could leave it. The mark of the focus stayed at the edge, over nothing.
- Now: The view goes with that node, so one can zoom in on it. Where the user has moved the view away from it, it stays there.
- Who notices: Everybody who works by keyboard.
- What to do: Nothing.

**Quick clicks on two lines**

- Before: Two clicks in quick succession on two different lines were taken for a double click, and the view zoomed in.
- Now: Each is a click of its own and the view stays. A double click on one line zooms as before.
- Who notices: Users who click on several lines quickly, one after the other.
- What to do: Nothing.

**How much a page loads**

- Before: About 24 kB with the page, and 172 kB more when a graph is shown (compressed, Svelte left out).
- Now: About 31 kB with the page, and 165 kB more for a graph in `radial`, 166 in `hierarchy` and 162 in `force`. A graph with boxes needs about 3 kB on top, once.
- Who notices: A page that has a `GraphView` but shows no graph yet loads about 8 kB more, for the parts that wait for a layout, for lines that can be chosen, and for boxes and strokes. A page that shows a graph loads as much as before, or up to 3 kB less with `force`.
- What to do: Nothing. Where the page itself must stay light, load the component that has the `GraphView` by `import()`.

### New

- **Nodes as boxes with their names inside.** `graphStyle.nodeTypes[type].box` makes the nodes of a type boxes, with `maxWidth`, `textColor` and, by `noteBy`, a second text under the name. A graph with a box is drawn to scale: all of it grows and shrinks as you zoom, and it is shown whole at 1:1 at most. A layout of your own gets a third argument, `room`, with the size of each node and of the view. `readLook` and `writeLook` keep a box. The built-in layouts draw boxes but give them no room, so boxes are meant for a layout of your own.
- **Lines that are chosen, pointed at and clicked.** `selectedEdges` draws the chosen lines over the others with their names, `pointedEdge` makes one look hovered, `onedgeclick` hears of a click or tap on a line and `onedgepoint` of the line under the mouse or a pen. With `onedgeclick` each edge has a button in the graph as text. `graphStyle.states.edge.selected` is the look of a chosen line.
- **Relations that do not hold can look so.** `graphStyle.edgeTypes[type].mark: "struck"` draws two short slanted strokes across each line of that type, in the drawing, its pictures by `toPng` and the legend. The package adds no words: the name of the relation must itself say "not". Name it so with `typeLabels`, and then add the mark. `readLook` and `writeLook` keep it.

### Repaired

- Moving and zooming the view of a large graph: the look of every node and line was worked out again whenever a movement began or ended, and when a node was hovered. That is left out. Turning the wheel in a graph of 5,000 nodes takes about a quarter less work when it is turned quickly, and a seventh less when slowly.
- `GraphMenu`: a menu whose words change in the step that opens it, as with the name of the node in them, stands inside the window also near its lower and right edge.
- `fitNodes`: after a click on the drawing, the nodes that it had brought into view are kept there when the drawing gets another size, until the user moves the view, as the guide says.
- On a page that shows the graph at another scale, by `transform: scale()` or `zoom`, names keep out from under the graph's buttons and parts of your own.
- Where data had edges of the type 1 and then of the type `"1"`, or the other way round, `hierarchy` and `radial` kept the old ranks, and Enter in `GraphSearch` could choose the edge that had taken the place of the one that was found. Both tell the two types apart now.

### Known limits

Those of 0.4.0, further down, hold for this release too, but for two that are repaired: the names after a node is opened, and the menu whose words change. One promise is withdrawn: under `radial`, the order of child nodes at the far left can still change when a node that is added becomes the parent of nodes shown there. 0.4.0 said that this version would repair it. It is rare and loses no node and no edge, so it stays a known limit, without a version named for its repair. Besides them:

- The name of a chosen line can cover the line, its arrow head and part of the nodes at its ends where these stand close together. Clear the choice, or zoom in, to see them. The next version is to improve it.
- A finger must meet a line almost exactly to choose it; the graph as text has a button for each edge. The next version is to give it more room.
- The built-in layouts do not know the size of boxes, which can lie on each other there.
- In Safari, a layout whose file could not be loaded because a small file that it shares with another one failed is not loaded again until the page is. The graph goes on in the layout it has.
- Lines that bend very far, as the outer ones of seven or more between two nodes at opposite ends of the graph, are still cut off in a picture of the whole graph.
- The two strokes of `mark: "struck"` can be hidden on a very wide line: where it bends closely over the edge of a wide box, or where it is short. Lines up to 3 pixels wide did not lose them in our trials.
- A name in a box has at most three lines of the box's `maxWidth`. What is over is cut with "…", also a single word that is too wide. The whole name, up to 1,000 characters, is shown while its node is hovered, selected or has the keyboard's focus. Where 200 characters follow each other without a space or a slash, only the beginning is shown there too.
- The code for boxes is loaded when the data first have one. If a graph is shown by then, its picture stays as it was until that code is there, marked as busy: also new data and what is to be hidden wait for it, and a click hands over what that picture shows. Give the graph a `{#key}` of its own where another user's data follow. A screen reader is told the number of nodes in the new data meanwhile. Where the code cannot be loaded, the graph says that it could not be drawn, and the next change of the data or `relayout()` tries again.
- A hidden box that is shown later can lie under the graph's buttons if the view showed the whole graph before. `fit()` brings it out.
- Edges that are alike in their ends, type and label and have no `id` share one line. If one of them goes and another comes in the same update while the pointer rests on that line, `onedgepoint` does not tell the new one until the pointer leaves it; a click hands over the right one. Give each edge an `id` to avoid it.
- Smaller findings are listed in [#122](https://github.com/hniedner/sveltekg/issues/122).
- This version was tried by hand on an iPhone 16 Pro Max and in Safari on macOS, each for a few minutes. It was not tried with a screen reader, nor by hand on an Android phone or on Windows.

## 0.4.0

The look of a graph can follow the columns of your data and can be saved, lines can be dashed or dotted, and no name stays away because the drawing was smaller before. Update from 0.3.0 as usual; what follows says what looks or behaves otherwise without a change of yours.

### New

- **A look by the columns of your data.** `graphStyle.nodeRules` and `edgeRules` give a style for each value of a column, or a scale from numbers to sizes, widths and colours, without a function. `GraphLegend` lists them. [An example](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#by-the-columns-of-your-data)
- **A look can be saved.** `writeLook` makes a text of the style, the layout, the words and what is hidden, and `readLook` reads it again, checked: it throws where the rest would show more than was saved, and tells what else it has left out. [An example](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#saving-a-look)
- **Dashed and dotted lines.** `line` in the style of an edge is `solid`, `dashed` or `dotted`. On a computer without a graphics card a graph with such lines draws fewer pictures a second; the guide has [the figures](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#what-it-costs).
- **Colours in pairs.** A colour can be `{ light: "#1d4ed8", dark: "#93c5fd" }` wherever a style takes one. Which one is drawn goes by what the drawing stands on.
- **What is hidden as plain data.** `GraphView` takes `hidden`, the same object as `GraphLegend`, beside `showNode` and `showEdge`.
- **The buttons below the drawing.** `controls="below"` puts them in a line under it, where they cover no node and no name.

### What changes for you

**Names after a change of size**

- Before: A drawing that became smaller and then as large as before, as with its window or by a divider, could miss up to half of its names until `relayout()` was called. While it got smaller about half of the names went at the first pixel, and came again once the size stayed.
- Now: The names are chosen anew for each size that stays, whatever room the last one had, and stay in sight while it gets smaller.
- Who notices: Everybody who changes the size of a crowded graph. A few names, about one in twenty in our trials, stand at another side of their node after such a change.
- What to do: Take out a call of `relayout()` that you have made for this, as the guide of 0.3.0 showed.

**A view that is sent somewhere while the graph is hidden**

- Before: After `flyTo`, `fitNodes` or `zoomIn` on a graph under `display: none`, as on a tab that is not open, the graph was at the place when it was shown, went back to the whole graph and glided there once more.
- Now: It is there from the first picture, where half a second or more lies between the call and the showing; before that the rest of the one glide is seen. The same holds in a panel that is still opening: once its size stays, the view is there without a second glide. Where the data, the layout or what is hidden change after the call and before the graph is shown, it still glides there from the whole graph, and may flash up at the place before that.
- Who notices: Users of graphs on tabs and in panels.
- What to do: Nothing.

**The border of a selected node on a light ground**

- Before: `#f59e0b`, 2.1 to 1 against white.
- Now: `#d97706`, 3.2 to 1. On a dark ground it is as before.
- Who notices: Who compares pictures.
- What to do: Nothing. For the old colour give `states.node.selected.borderColor` in `graphStyle`.

**What has no type, in the legend**

- Before: An entry without a type had no text beside its sample.
- Now: It says "(empty)". `blank` in the `messages` of `GraphLegend` is the word.
- Who notices: Who lists an empty type, or has a style for it.
- What to do: Give `blank` for another word or language.

**A picture that never comes**

- Before: In rare cases Chromium did not answer when `toPng()` asked it for a picture, and the promise stayed open.
- Now: After ten seconds, or later for more than 24 million pixels, the picture is written another way.
- Who notices: Users who had waited.
- What to do: Nothing.

**Grounds that let the page through, or are in the middle**

- Before: Under light names a transparent drawing was taken for light, and a thin dark one over a light page, as `rgba(0, 0, 0, 0.3)`, for dark. Pills on a middle grey or a strong colour, as `#3b82f6`, were tinted as on a light page.
- Now: The first is taken for dark, the second for light, and such pills are tinted as on a dark page.
- Who notices: Pages that set `--skg-drawing` to such a colour: edges, and nodes that are hovered or muted, look otherwise there.
- What to do: Nothing.

**`controls`**

- Before: `0` or an empty text took the buttons away.
- Now: Only `false` does.
- Who notices: JavaScript that hands over such values.
- What to do: Write `false`.

**`hidden` and `GraphLegend`**

- Before: A prop `hidden` of `GraphView` did nothing, and the legend knew the type 7 as hidden only where `hidden` had the number.
- Now: It hides, and where it is unclear, as with a field of another name, nothing of the graph is shown and `ondataissue` hears of `failed-filter`. The text `"7"` counts for the number too.
- Who notices: Who has passed such a prop by chance.
- What to do: Look at what is in it.

**Types**

- Before: The colours of `NodeStyle` and `EdgeStyle` were texts, `EdgeStyle` had no `line`, and `controls` was a boolean.
- Now: A colour is a `GraphColor`, a text or a pair, `line` is there, and `controls` is `boolean | "below"`.
- Who notices: Who reads a colour out of a style, or builds a whole `EdgeStyle`, gets a type error. Who gives styles to the package notices nothing.
- What to do: Say which of the two colours is meant; add `line: "solid"`.

**How much a page loads**

- Before: About 24 kB with the page and 173 kB when a graph is shown, compressed.
- Now: About 27 kB and 174 kB.

### Known limits

Those of 0.3.0, further down, hold for this release too, but for the three that it says 0.4.0 is to repair. Besides them:

- In a graph of more than 150 nodes a view that quickly gets much smaller has few names until those for its size are chosen, and a small change of size after `fitNodes` can leave one of the names asked for cut at the edge: call it again then.
- Where dashed lines of several edges share a short last stretch at a node, their dashes can fall between each other there, and that stretch looks solid.
- A saved look is no protection: what nobody may see must not be in `nodes` and `edges`.
- The full name that is shown while a node is pointed at does not go by Escape.
- A graph that is shown for the first time after it was hidden has another arrangement for up to half a second. Where nodes were added while it was hidden, the view is too close for a moment and glides back. Both as in 0.3.0.
- After a node is opened, some of the nodes that `fitNodes` brings into view can have no name although there is room, as in 0.3.0: in our trials under `radial`, in a window of 1,000 pixels, three to all nine of nine. Pass their ids as `selected` too, and all have theirs; `fit()` brought at least eight. The next version is to repair it.
- Under `radial`, the order of child nodes can change when a newly added node becomes the parent of nodes that are already shown at the far left, above and below the middle's height, as in 0.3.0. No node and no edge is lost. The next version is to repair it.
- A `GraphMenu` whose words change as it opens, as with the name of the node in them, can lie partly or wholly out of the window when it opens near the lower or the right edge, as in 0.3.0. Words that are the same for each node, as "Expand", keep it in the window. The next version is to repair it.
- Under `hierarchy` and `radial` a main edge without a colour of its own is a little darker on a light ground, and lighter on a dark one, than its sample in `GraphLegend`. Give the types colours in `graphStyle` where that matters.
- A drawing lower than about 120 pixels has nodes too small to be seen, and one lower than 60 is upside down, as in 0.3.0. The guide has a least height for a pane.
- In the open text a single word of about 30 letters or more scrolls sideways on a page zoomed to 400 %, as in 0.3.0.
- It was not tried with a screen reader on this version, nor by hand on a phone.

## 0.3.0

`GraphSearch` finds edges and has two switches, pills are seen, and a view that shows the whole graph goes on showing it when the graph changes. Update from 0.2.1 as usual; what follows says what looks or behaves otherwise without a change of yours.

### New

- **A search for edges.** Give `GraphSearch` the `edges` and `onchooseedge`, and with `typeLabels` the words for their types: a query finds an edge by its label, its type, or a piece of the whole line, as "part of hea". Nodes and edges stand under headings of their own, each with its count. Page Up and Page Down go ten entries.
- **Every match can be reached.** Where there are more matches than are shown, the last entry shows more.
- **Two switches for the search.** With `switches` the user has the checkboxes "Exact", which finds only what is the query as a whole, and "Case sensitive", which finds only what has its capital and small letters and its accents. Both are off at first.
- **Colours for pills.** The tokens `--skg-pill` and `--skg-pill-text` give all pills a ground and letters of your own.

### What changes for you

**The whole graph stays in view**

- Before: The view stayed where it was when nodes came or went, and new ones could lie outside it.
- Now: A view that shows the whole graph glides to the whole again if some of the graph is out of sight after a change, or the graph is small in the view.
- Who notices: Pages whose graph grows or shrinks while it is shown whole. Once the user has moved the view or dragged a node, or `flyTo` or `fitNodes` has moved it, it stays as before.
- What to do: Nothing.

**`limit` of `GraphSearch`**

- Before: It was the most matches there could be.
- Now: It is how many are shown at first; "Show … more" follows, also without edges.
- Who notices: Who counts the options in a test finds one more. Who wanted a list that ends there.
- What to do: For a list that ends at ten, search with `findNodes`, which has not changed in this.

**The list of matches**

- Before: A `ul`.
- Now: A `div` with a `ul` in it.
- Who notices: Rules of your own for `.skg-options`.
- What to do: Look at them.

**Words of the search**

- Before: `GraphSearchMessages` had fewer words.
- Now: It has eight more: `labelWithEdges`, `nodes`, `edges`, `countEdges`, `more`, `noneWithEdges`, `exact` and `caseSensitive`.
- Who notices: Who gives only some words, as the type of the prop allows, has the English ones for the new. Who builds a whole `GraphSearchMessages` gets a type error until all are there.
- What to do: Add `more` to a translation at once, and the others with the edges and the switches.

**Pills look different**

- Before: A pill had the colour of the drawing, so that only its outline was seen.
- Now: It has a soft tint of its node's own colour and a fine border, tuned for light and for dark pages. The name of a node that is hovered, selected or current is turned round.
- Who notices: Applications with `labels="pills"`, in `toPng` and in print too. The same nodes are named, and every name stands where it stood. With `plain` and `off` nothing changes.
- What to do: Nothing. For pills in the colour of the drawing, as before, set `--skg-pill` to it and `--skg-pill-text` to that of your labels.

**Characters that show nothing**

- Before: A label with a soft hyphen or a zero-width space in it, as copied from a web page, was not found by its letters.
- Now: `GraphSearch` and `findNodes` pass over such characters.
- Who notices: Users who find more.
- What to do: Nothing.

**The drawing library, sigma 4.1.4 in place of 4.1.2**

- Before: After two fingers had zoomed the view, the one that stayed did nothing until it was lifted.
- Now: The finger moves the view on; with `gestures="shared"` it still does nothing.
- Who notices: Hands on a touch screen.
- What to do: Nothing.

**Names that turn the direction of reading**

- Before: A label or a type that closes a direction of reading it has not opened, or leaves one open, could turn round the package's own words beside it in the graph as text.
- Now: Such a name is written without these marks, in the drawing, the text, the legend and the search. Names of up to 200 letters whose marks are in pairs stay as they are; a longer one, which is cut, may lose them.
- Who notices: Nobody whose names are in order, also in Arabic and Hebrew.
- What to do: Nothing.

**The marked match when other data come**

- Before: It could come to stand where the list has to be scrolled to see it, and Enter chose it all the same.
- Now: The list follows a marked match that was in sight. One that the user has scrolled away is left where it is.
- Who notices: Users of a search whose data change while its list is open.
- What to do: Nothing.

**Names in `hierarchy` as the view comes closer**

- Before: In a graph with many second parents, as one of dependencies, a view two to four times as close as the whole graph had few names or none, also after `fitNodes`.
- Now: From a little over twice as close on, a name whose place in the layout is taken stands at another side of its node, over three lines at most; from about four times on it takes any, as before. In a graph of many hundred nodes the less important ones come later. The whole view is as before, and so is a narrow one with all nodes in one column; `labels="pills"` has not changed. In `radial` a closer view may have a name more.
- Who notices: Users who zoom into a wide `hierarchy`: more names, and more of them over a line. Pictures that you compare in a test.
- What to do: Nothing.

### Known limits

- In a wide `hierarchy` a view a little over twice as close as the whole graph can lose some names when the graph changes a little; zooming in a step brings them back. In 0.2.1 those names were not there yet.
- In a wide `hierarchy` of up to 150 nodes a closer view has fewer names than in one of a few nodes more, as in 0.2.1, where the difference was larger.
- `fitNodes` does not bring the name of every node it shows where these lie far apart in a large graph, as in 0.2.1; the guide said that it did. Pass the ids as `selected` too, and all have theirs.
- A large graph in `hierarchy` takes its time, as in 0.2.1: on a fast Mac its first picture is there after 0.17 seconds with 500 nodes and after 0.7 with 5,000, for the names get their places first. `radial` takes 0.45 and `force` 0.3 with 5,000.
- It was not tried with a screen reader on this version, nor by hand on a phone.
- In `GraphSearch` names that look alike have their ids beside them only where both are shown. Two edges that differ only in having an empty label and none, and nodes with the ids 1 and `"1"`, look the same there.
- With reduced motion, `flyTo` or `fitNodes` in one step with new data shows more around what was asked for than without: the view is first the whole of the new graph, and in 0.2.1 it was not. What was asked for is in view either way.
- In an application with Svelte's `experimental.async`, a marked match may still come to stand out of sight when other data come.
- `GraphSearch` keeps the text of the last choice when it is given another data set. Put a `{#key}` around it where that is not wanted.
- **Names can stay away after a change of size.** When the drawing becomes smaller and then as large as before, as in a resized window, by a divider, or in a pane of a fixed height when "Graph as text" is opened and closed, some names can be gone; in the worst case tried, 15 of 32. The nodes stay, and the text has every name. It is so in 0.2.1 too. `relayout()` brings the names back, but lays a graph that has grown out as if it were the first, which can be quite another picture; the guide shows how to call it once the size has come to rest ("Names that stay away after a change of size"). 0.4.0 is to repair it.
- In rare cases Chromium never answers when `toPng()` asks it for a picture, and the promise stays open. The guide shows how an application stops waiting; 0.4.0 will do so by itself.
- Where a graph is removed within some milliseconds of a change of the page's colour scheme, the console can show an uncaught error of the drawing library. Nothing else happens, and other graphs go on. 0.4.0 repairs it.

## 0.2.1

**Update: this release repairs faults of 0.2.0 by which data that other people write can stop the page that shows them, and by which a key can act on another node than the one that was meant.** [The advisory](https://github.com/hniedner/sveltekg/security/advisories/GHSA-vhw2-59gv-mpfj) says who is affected and what helps until you can update. It brings no new feature.

### What changes for you

**Long types and labels**

- Before: In the graph as text the type of a node or an edge, the label of an edge and a node's name in its own entry stood in full, at each node and edge that had them. One type of a million letters at a thousand edges stopped the page when the text was opened. `GraphLegend` wrote a type without words in full.
- Now: A type and the label of an edge are written with at most 200 letters, as names at the other end of an edge were already. Of a node's label the first 1,000 letters are read: so much stands in its own entry and in `GraphSearch`. Two types that differ only further on are still two, each with its own style and words, and `ontoggle` hears of the whole type; from 16,384 letters on see the next change.
- Who notices: Types and labels that are whole texts; functions in `messages` that are handed a relation, a name or a type, which get as much of it as is written. One that throws still takes the page away: it is your own code.
- What to do: Nothing.

**Ids, types and labels of edges of 16,384 letters and more**

- Before: Thousands of them, all different, of one length and with the same beginning, held a server up that makes the page: 3,000 of 17,000 letters each for about 10 seconds at every request. Node tells texts that long apart by their length alone before it compares them. A browser was hardly slower for them.
- Now: A node whose `id` or `type`, and an edge whose `type` or `label`, has 16,384 letters or more is left out and told as `unusable-node` or `unusable-edge`. Nothing is cut in silence, for two that differ further on would become one. `GraphLegend` has no entry for such a type, and `selected`, `hidden` and `fitNodes` pass over such ids and types. The label of a node may have any length. The time that your framework takes to write such data into the page is not the package's.
- Who notices: Whoever has whole texts as ids, types or labels of edges.
- What to do: Give such records a short id or type of their own, and keep the text in `data`.

**Ids and types that are numbers**

- Before: Node finds a number among others by a rule that anybody can reckon with, and Chrome also a text that is a whole number, as `"131072"`. Tens of thousands that were chosen for it, as ids of nodes, in `selected`, in `hidden` or in a search, held a server or a tab up: 30,000 numbers, less than one megabyte, a server for 3 seconds, and 60,000 for 11; 30,000 such texts Chrome for about 10.
- Now: Ids, types and labels are looked up by a text that is never a number. Those that we know of then take no longer than others: the numbers on a server with Node 26, and the texts, 30,000 of them, in Chromium, Firefox and WebKit. What you hand over and get back stays as it was: 1 is another id than `"1"`, `ontoggle` hears of the number, and the `Map` of a layout of your own has your ids.
- Who notices: Nobody with usual types. A function or a symbol as a `type` makes the record unusable.
- What to do: Nothing. Keep Node up to date: before its security releases of March 2026 it had the same fault for texts that are whole numbers ([CVE-2026-21717](https://nodejs.org/en/blog/vulnerability/march-2026-security-releases)).

**Types and labels that are no texts**

- Before: The functions in `messages` got a type or the label of an edge as it was given: a number, a list, a date. The label 0 of an edge was not said in the graph as text. A text in place of the list in `hierarchyTypes` or `center` was read by its letters or its parts.
- Now: They get a text: `"5"` for 5; only `null` and what JavaScript takes for false, as 0, come to `messages.node` as they are. The label 0 is said, and -0 counts as 0. A type or label that is a list, an object or a date counts as its text, so that edges with `["part of"]` and with `"part of"` stand in one group. A text in place of the list means the one type or id that it is, and an empty one counts as not given, also for a layout function of your own.
- Who notices: JavaScript, or TypeScript with a cast, for the types ask for texts; functions in `messages` that compare with a number.
- What to do: Compare with the text.

**A picture asked for by a graph that goes**

- Before: `toPng()` never answered where the application took the graph off the page in the same step, as with a button that saves and closes: neither a picture nor an error.
- Now: The promise is rejected with the error that the graph is no longer on the page. A picture or a move of the view that is asked for from the cleanup of an effect, after another in the same step, is no longer passed over. To have the picture, await it before you take the graph away.
- Who notices: Applications that ask and close at once, or that ask from the cleanup of an effect.
- What to do: `await graph.toPng()` first, then close.

**Names of very many short words**

- Before: A thousand names that begin alike and differ at their end, each of some 95 words of one or two letters, held up the page for 4 seconds on a fast Mac while places for them were looked for, and 4,000 of them for 16.
- Now: Where each name is broken into lines is looked for once: in Chrome a thousand of them take about half a second, in Firefox and Safari one to three, most in scripts whose letters join, as Arabic. The picture is the same.
- Who notices: Nobody with usual names.
- What to do: Nothing.

**The focus in the graph as text**

- Before: When the entry that had the focus went, the name of the next one had it, and Enter or Space, which may have been on their way, clicked that node. When the edge of a focused link went, Enter closed the text.
- Now: The focus goes to the entry itself, the one in that place or the one that the link was in, and Enter and Space run nothing. Where none of the entries is left the list has the focus, and where all nodes are hidden the view. The summary, on which Enter closes the text, no longer gets it by itself, neither when a button of a long text goes or the text closes for having grown too long, nor when the drawing fails, nor from a menu whose node has gone: the text or the view has it. In the drawing the half second in which no key acts on the neighbour of a node that has gone begins anew when the focus comes back, as from a menu or a dialog, to a node that has gone meanwhile.
- Who notices: Who uses the keyboard: Tab goes on to the name in the entry. Tests that expect the focus on a button or on the summary.
- What to do: Nothing.

**The only match of `GraphSearch`**

- Before: Enter chose whatever was the only match by then, also one that had just come in the place of another.
- Now: It chooses the only match that was there first since the user typed. Where that has gone Enter chooses nothing until the user types again or marks a match with an arrow key.
- Who notices: Searches whose `nodes` change while somebody types.
- What to do: Nothing.

**Data that cannot be read**

- Before: A field that throws when it is read, as a getter of a class or a proxy may, and a `nodes` or `edges` that is no list, as the answer `{ error: "…" }` of a service, took the graph away, and on a server the whole page.
- Now: Each field of a node or edge is read once. A record with one that throws is left out and told, as `unusable-node` or `unusable-edge`; what is no list counts as none and is told the same way, once. A field that throws in what `nodeStyle` or `edgeStyle` answers is told as `failed-style`, one in `graphStyle` as `unusable-style` with the error as its `value`; in `typeLabels`, `messages` and `layoutOptions` it counts as missing. `selected`, the lists of `GraphLegend`, `GraphMenu`, `GraphLayoutChooser` and `GraphSearch`, and the ids of `fitNodes` count as not given where they are no list. A `label` of `GraphView` or `GraphMenu` of which no text can be made is empty, and of the lists in `layoutOptions` only what may be an id or a type is read. An edge whose `label` is empty shows its type while it is hovered, as the graph as text has said all along. An edge's `label` that is `false` is none. A `direction` that is no text counts as not given, also for a layout function of your own. The warning for an edge whose end is no id says so, and no longer makes a text of it.
- Who notices: Who changes the label or type of a node or edge in place, without `$state` and without a new array: it is read again with the next `nodes` or `edges`, and no longer with the next style.
- What to do: Hand in a new array when the data are others, as before.

### Known limits

Those of 0.2.0, further down, hold for this release too. Besides them:

- **Not searched from outside:** nobody outside the project has yet looked for further data that are made to hold this version up. What we know of is repaired and tested by ourselves. So limit how much you hand over of what other people write, and on a server above all.
- **Very many nodes and edges** still make the page stand still, once, when they are laid out and drawn: 4,000 nodes with 79,000 edges for one to two seconds on a fast Mac that has nothing else to do, in `hierarchy` up to 6, and up to 14 where it was busy; up to 16 without a graphics card, and longer on a slow machine. Limit how many you hand over of what other people write.
- **`hierarchy` with pills, the largest nodes and the widest lines** takes longer than in proportion where thousands of nodes have one parent: 1 second at 1,000, 8 at 4,000 on a slow machine.
- **`force` where the browser draws in software and does not say so** moves slowly until it rests: about 50 seconds for 1,000 nodes with 2,000 edges on a slow machine. The page answers meanwhile.
- **Thousands of long names of very many short words** still take their time in Firefox and Safari: 4,000 in Arabic about 10 seconds, once. Usual names take less than one.
- **Thousands of nodes of one parent that are all selected at once** in `hierarchy` make the page stand still for about 5 seconds at 4,000.
- **The half second after a focused node has gone** counts from the change, not from when it is seen: where the page is busy, a graph of a thousand nodes is drawn in software, or the graph is hidden while its layout is worked out, the picture can come later, and Enter or Space may then act on the neighbour. Where the item of a menu opens a dialog, and the node of that menu went while the menu was open, it runs out behind the dialog, as in 0.2.0. The same as on a busy page holds for keys that were pressed one after the other before the change, as Tab and Enter in the graph as text. In a graph that was emptied and filled again Enter and Space may do nothing for half a second, where a node that had once had the focus went before.
- **Tens of thousands of ids in `center` that no node has** hold up `radial`: 30,000 of them at 10,000 nodes about 0.7 seconds, as in 0.2.0.
- **A type that is the number 0** is not said in the graph as text; the text `"0"` is.
- **On paper a drawing that is wider than the sheet** is cut off at the right. The open text is whole there, but in a pane that the graph fills, and `toPng({ whole: true })` gives a picture of the whole graph to print.
- **A dragged node** stays behind the pointer by the length of the first movement that the browser tells of: a pixel or so, and more after a quick flick on a busy page.
- **Several records that are no objects**, as `null` twice, are told to `ondataissue` as one.
- **Hundreds of edges between the same two nodes** under `force` make a band that runs out of the view.
- **Hundreds of accents on one letter** are drawn over what is above and below the name.

### Corrections of the notes on 0.2.0

- The head of an arrow is no wider than the node it points at only as long as that leaves it two and a half times as wide as its line. Under wider lines it has that width, or nobody could tell it from the line, and can be wider than a small node. The notes said that it is never wider.
- An unknown `direction` was no error in 0.1.0: the graph was drawn as with `BT`. In 0.2.0 it is `auto`, so such a graph may look otherwise.
- That of the types in `nodeTypes` the first 200 letters are used holds since 0.2.1.

## 0.2.0

**Update: this release repairs security faults of 0.1.0.** [The advisory](https://github.com/hniedner/sveltekg/security/advisories/GHSA-vx75-8x5x-gvg8) says who is affected and what helps until you can update.

### What changes for you

Everything that behaves otherwise than in 0.1.0, for who changes nothing in the application. New features stand further down, with more on each of these.

#### Refused, or done more carefully

**`showNode`, `showEdge`**

- Before: Any answer that JavaScript takes for true showed the node: a promise, the text `"false"`, `-1`.
- Now: Only `true` shows it. `false`, `null` and nothing hide it. With any other answer, also a number, and where the function throws, nothing of the graph is shown: "This graph cannot be shown." stands in its place, and `ondataissue` hears of `failed-filter`, whose `error` says why. Before, a function that threw took more than the graph away, in SvelteKit the whole page.
- Who notices: Functions that answer with a number, a text or an object, or that are `async`.
- What to do: Answer `true` or `false` at once: `Boolean(node.count)` in place of `node.count`. TypeScript finds such functions; in JavaScript look at each, also at those that answer so for some nodes only.

**Names and types of all nodes stand in the source of a page rendered by a server**

- Before: The page had a summary only, with the numbers of nodes and edges.
- Now: It has the whole graph as text: the name and type of each node and all edges by relation, up to 5,000 nodes and edges together and 500,000 letters. Who opens the page, or a search engine, can read them without a click and without a script. What `showNode` and `showEdge` hide is not in it, nor is `data`.
- Who notices: Every application that renders on a server, as SvelteKit does by default. With 2,000 nodes and 3,000 edges the page is about 40 kB larger, compressed.
- What to do: Hand over on the server only what the visitor may read; what a `load` function of SvelteKit answers is in the source in any case. To keep the graph out of the source, render it in the browser only: `{#if browser}<GraphView … />{/if}`, in SvelteKit 3 with `import { browser } from "$app/env"`, in SvelteKit 2 from `"$app/environment"`. The summary and the room for the drawing then come with the script too, so give the element around it a height.

**Sizes**

- Before: Any number over 0.
- Now: `size` and `borderWidth` from 0.01 to 200 pixels, `width` from 0.01 to 50, both widths also 0. Any other is not used, and told to `ondataissue`: the next lower style's, or the usual size, stands in, and not the nearest bound.
- Who notices: Styles that are reckoned from data.
- What to do: Keep them in these bounds, as [the guide's `scale`](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#by-the-properties-of-nodes-and-edges) does.

**Odd records**

- Before: One that was `null`, or had a field of which no text can be made, could keep the graph from being drawn.
- Now: It is left out and told: `unusable-node`, `unusable-edge`. An `id` is a text or a number.
- Who notices: A `switch` over `kind` in `ondataissue` that names all kinds, and what reads `issue.node` or `issue.edge` without a look at the kind.
- What to do: Add these two, whose `node` and `edge` are `unknown`, `failed-style`, which has the node or edge in `of` and the `error`, and `failed-filter`.

**A style function that throws**

- Before: The graph was not drawn.
- Now: That node or edge has the next lower style, and `failed-style` is told.
- Who notices: Who relied on the error.
- What to do: Listen to `ondataissue`.

**Odd options**

- Before: An unknown `layout` was an error, and with an unknown `direction` the graph was drawn as with `BT`; `null` as `layout` drew nothing, and as `draggable` or `controls` was off.
- Now: An unknown one is `auto`, and `null` is the default.
- Who notices: Settings that are read from an address or a store.
- What to do: Nothing; to turn one off write `false`.

**`nodeTypes`, `typeLabels`**

- Before: Any words of any length.
- Now: Words are a text or a number, of which the first 200 letters are used.
- Who notices: Very long words for types.
- What to do: Shorten them.

**An open menu whose items change**

- Before: The focus and a press stayed on the place in the list, so that another item than the one meant could run, as "Delete" for "Rename".
- Now: They stay on the item. Where that is gone the menu itself has the focus, and Enter runs nothing. The same holds for the matches of `GraphSearch`, the legend and the links in the text.
- Who notices: Menus that show "Loading" first; tests that expect the first new item to have the focus.
- What to do: Nothing; the first arrow key goes to the first item.

**A focused node that goes**

- Before: The next key acted on the node beside it at once.
- Now: Space, Enter and the menu's keys do nothing for half a second.
- Who notices: Tests that press a key right after such a change.
- What to do: Press an arrow key first, or wait.

**Several nodes with one `id`**

- Before: `GraphSearch` and `findNodes` found all of them.
- Now: They find the first, which is the one that is drawn.
- Who notices: Data with ids that repeat.
- What to do: Make them differ; `duplicate-node` tells of them.

**Layout functions**

- Before: They got the component's own arrays.
- Now: They get copies.
- Who notices: One that sorted them, which gave nodes each other's colours.
- What to do: Nothing.

#### Looks different

**A page with a dark `color-scheme`**

- Before: The drawing stayed white.
- Now: It is dark, with its labels, the map, the samples of the legend and the PNG picture.
- Who notices: Pages with `color-scheme: dark`, or `light dark` for a reader whose system is dark; colours that you chose for a white ground.
- What to do: `--skg-drawing: #ffffff` keeps it light, with black labels.

**`radial` with more than about 100 nodes**

- Before: Branches of one width.
- Now: Each branch by what hangs on it, on larger rings: fewer crossings, and smaller nodes where the graph is seen whole.
- Who notices: Pictures that are compared.
- What to do: Take new ones.

**More than twelve loops at a node**

- Before: Each was larger than the one before.
- Now: From the twelfth on they are of one size.
- Who notices: Nodes with very many edges to themselves.
- What to do: Nothing.

**The place of `GraphSearch`**

- Before: A line for what it says, as "7 nodes found", was kept free beside or under the field.
- Now: No line is kept free: the search takes up to 32 pixels less, and what comes after it stands higher. What it says lies over the page, under the field.
- Who notices: Pages with a search, and pictures of them; your own rules for `.skg-said` and `.skg-options`.
- What to do: Give it a margin if you want the room back.

**More names, and smaller heads of arrows**

- Before: In a graph that is seen whole a name without free ground was left out. The head of an arrow went by the width of its line.
- Now: Up to a dozen such names stand over a few lines, on a ground of their own; `radial` names the heads of families so in graphs of any size. Another name may give way for them or stand elsewhere. A head is no wider than the node it points at, less a little, but at least two and a half times as wide as its line: smaller at dots, and under wide lines at nodes of any size.
- Who notices: Pictures that are compared.
- What to do: Take new ones.

**Without scripts**

- Before: The empty drawing, the search and the choice of layouts were there and did nothing.
- Now: They are hidden, and the graph is there as text. The buttons over the drawing and its role `application` come with the script and are not in the source of a server's page.
- Who notices: Readers and tests without scripts.
- What to do: Nothing.

**The overview map in a drawing under 534 pixels wide**

- Before: 160 by 104 pixels.
- Now: Three tenths of the width.
- Who notices: A rule of yours for `.skg-minimap` that sets one side only.
- What to do: Set both.

#### For those who write tests, CSS or types

**The graph as text**

- Before: A link was called by its relation and its node, and types were not said.
- Now: A link is called by its node alone, in a group that is called by the relation with its colon, as "part of:". Where nodes have several types each entry says its own: "Heart, organ", in the words of `messages.node`, which so far were for the drawing's button only. A text with more than 20 buttons has one more before it and one after it, by which the keyboard passes them.
- Who notices: Tests that find them by name; complete `messages` objects in TypeScript.
- What to do: Look for the button `Heart` within the group `part of:`, and for `Heart, organ` as the entry, which is a button with `onnodeclick` and plain text without. A test that looks for the button `Heart` alone now finds the link in another entry. If your types are codes, give `GraphView` the same `typeLabels` as `GraphLegend`, or the codes are read. Add the texts `toEnd`, `toStart` and `refused`.

**sigma, and how much a page loads**

- Before: sigma `~4.1.2`. About 16 kB at once and 163 kB when a graph is shown, compressed.
- Now: sigma at exactly 4.1.2. About 18 kB and 168 kB.
- Who notices: Applications updated with npm, which may keep a newer sigma beside this one, 6 kB more; those that use sigma themselves; checks of a page's size.
- What to do: Run `npm dedupe` after the update. Use the same version of sigma if you use it yourself.

### Known limits

- **How many graphs a page can hold.** Chromium and WebKit keep 16 drawings at once, Firefox at least 20. With more the browser stops the oldest: a sentence and the graph's text stand in its place.
- **How large a graph can be.** It is made for a few thousand nodes. `force` goes on settling for about 7.5 seconds at 5,000 nodes on a fast Mac. With 4,000 nodes and 79,000 edges the page stands still for about 4 seconds there, and for 16 without a graphics card. Limit what others can hand in.
- **Hiding is no protection.** The page has all the data that you hand in, also what `showNode` hides.
- **A graph that changes more often than about twice a second** in `force`, `hierarchy` or `radial` shows the names of new nodes once it rests, and may grow out of the view: call `fit()`.
- **Under CSS `zoom`**, not under a transform nor the browser's own zoom: `GraphMenu` opens at its point times the zoom, as in 0.1.0, so hand it a point that is divided by it, `at={{ x: x / 1.4, y: y / 1.4 }}` under `zoom: 1.4`, or place it outside what is zoomed. In WebKit give the overview map its width and height in pixels, or it is misdrawn. Firefox applies the zoom twice to the height of the drawing, which it did not in 0.1.0.
- **In Safari's engine** a graph that stays on the page is stopped after some fifteen drawings beside it have come and gone: of a graph in a dialog that is opened and closed, or of one that has no nodes for a moment between two data sets. Its text stays; a `{#key}` around it makes it anew.
- **In a closed shadow root** clicks on the drawing do nothing. Use an open one, `attachShadow({ mode: "open" })`: all works there.

### Minor Changes

- d2ce9ea: On a page whose `color-scheme` is dark the drawing now turns dark by itself, with its labels, the overview map, the legend's samples and the PNG picture, and it follows when the scheme changes. Before, it stayed white until the application set `--skg-drawing` and `--skg-label`. To keep it light on a dark page set `--skg-drawing: #ffffff`; colours that you give in `graphStyle`, `nodeStyle` or `edgeStyle` stay as they are, so see that they show on a dark surface too. Nothing changes on a light page or one that sets no `color-scheme`. When a token changes its colour the labels now take it at once.
- a1a796e: `radial` names the heads of families: a node with three or more under it has its name also where only lines are, on a ground over them. The picture of a large graph says what each of its fans is. With `labels="pills"` `hierarchy` names more of them too.
- 74aa758: `fitNodes(ids)` shows some nodes with their names, such as the selection, the matches of a search or a node with its neighbours, and keeps them in view until the user moves it or the graph changes.
- aa6fef3: `--skg-height` can be a percentage: the graph with the line of its text then fills that share of the element around it, in a flex or grid pane too, and the open text scrolls in it. Until now the drawing had no height then. Lengths stay what they are.
- 74aa758: `GraphView` tells which node the user points at, by the mouse, a pen or the keyboard's focus: `onnodepoint` hears of the node, and of `undefined` when there is none. `pointedNode` draws a node as if the pointer were over it, for one that is pointed at in another view, such as a table. Nodes that only pass under a mouse at rest, while the view or a layout moves, no longer look hovered.
- b6885fa: The graph as text is quicker to get through: a link to another node is called by that node alone, in a group with the name of the relation, instead of repeating the relation each time, and a text with more than 20 buttons has one before it that leads past them and one after it that leads back. Their words are the new `messages` `toEnd` and `toStart`. Tests of yours that find such a link by a name with the relation in it need the name of the node, within the group.
- 3663d9f: `radial` with more than about 100 nodes gives each branch its share of the circle by what hangs on it: in a tree no two lines cross any more, but for those of a very large family far from the middle. The rings are larger where that needs more room, so that such a graph seen whole has smaller nodes than before.
- b0bda62: `showNode` and `showEdge` that answer with anything but `true`, `false` or nothing at all, as a promise, a text, a number or another object, or that throw, have nothing of the graph shown, on a server too, and the graph's place says so; before, they showed what they may have been about to hide. Write `showNode={(node) => Boolean(node.count)}`, not `node.count`. The guide says that `showNode` hides and does not protect, and that `GraphSearch` finds what is in the `nodes` it is given.
- `gestures="shared"` leaves a plain wheel and one finger to the page, so that a page around the drawing scrolls; the wheel zooms with Ctrl or Cmd held, and two fingers move and zoom the view.
- 90c5df7: More names in small graphs, above all in `hierarchy`: where the whole graph is seen, up to a dozen names that find no free
  ground stand over a few lines. The head of an arrow is smaller where
  it points at a small dot, so a graph in a narrow view, whose nodes are dots, can be read.
- 8377cf1: A page rendered by a server has the whole graph as text, up to 5,000 nodes and edges together with up to 500,000 letters, so that it can be read before the script is there and without one. Until then it has no buttons that do nothing and says that the drawing is busy. Where scripts are off, the empty drawing, the search and the choice of layouts are hidden.
- 1e5a5ad: The token `--skg-text-height` gives the open graph as text a largest height, in which its list scrolls. Without it the text is as long as it takes, as before.
- b8685fc: `GraphView` takes `typeLabels`, as `GraphLegend` does: the words for the types stand on the hovered edge, in the name of the button over the current node and in the graph as text. The graph as text now says the type of each node, with or without `typeLabels`, unless all nodes have the same.
- 8377cf1: Data that nobody has checked no longer take the graph away. `ondataissue` hears of four more kinds, which a `switch` over `kind` may want to name: `failed-filter` for `showNode` and `showEdge`, `unusable-node` and `unusable-edge` for a record that is no object, has no id that is a text or a number, or a field of which no text can be made, which is left out, and `failed-style` for a node or edge for which `nodeStyle` or `edgeStyle` threw, which has the next lower style. A `size` or `borderWidth` is used from 0.01 to 200 pixels and a `width` to 50; any other is not used, and told; `borderWidth` and `width` can still be 0. Before, one very large node, or many loops at one, held up the page while names were placed; loops from the twelfth on are now as large as that. A `layout` that is no layout's name, as from an address, is taken for `auto`, as is an unknown `direction`; `null` in `layoutOptions` counts for nothing, as does what is no list in `hierarchyTypes` or `center`. `nodes` and `edges` of `null` are none. A layout function gets arrays of its own: one that sorted them gave nodes each other's colours.
  
  A name with a character that turns the direction of reading no longer turns the id beside it in `GraphSearch` or the names after it in the text. Labels that look the same have their ids in the search, also where they differ in characters that are not seen or in how an accent is made up. Of several nodes with one id the search finds the one that is drawn. An edge whose label shows nothing is named by its type in the text. `flyTo` goes to a node whose id is a number too.
  
  `GraphLegend` takes types that read alike, as `1` and `"1"`, which kept the page from starting, and a list of tens of thousands no longer holds up the page or the server. Of the words in `typeLabels` the first 200 letters are used.

### Patch Changes

- 5856026: A menu that changed while it was open could run another item than the one that was pressed or had the focus, such as "Delete" in place of "Rename"; and the search could choose another node than the one that was pressed. What is pressed or has the focus now stays what it was. Where that item goes, the menu itself has the focus, and Enter chooses nothing. The click of a finger, which a browser gives to what is under it when it is lifted, counts for what it came down on only. A key that was on its way when the focused node went no longer acts on the node beside it. A finger that rests on an edge that goes meanwhile asks for no menu, and the button on the current node names none that is hidden, also while the browser has taken the drawing away.
- After the page was zoomed, or the window moved to a screen with other pixels, a click could be on another node than the one that was seen, until the drawing got another size: nodes were drawn beside their names. The drawing now follows at once. In a page or part that is shown at another scale, by CSS `zoom` or a transform, the pointer missed the nodes; it is now on what is seen.
- A node whose label has changed no longer shows the old one until names are chosen again, which took as long as the graph went on changing. In a shadow root `--skg-height` works as in the page. An entry of the legend that goes with the focus leaves it to the legend.
- 5cde552: The search is quicker in labels with many accents on one letter.
- cdf2be5: The first picture of a graph comes earlier. At 99 nodes in `hierarchy` it takes 125 ms instead of 170 in Chromium on an Apple M4 Max. The browser makes only those programs of the drawing that it needs, and makes them side by side where it can. The picture is the same. The package now takes sigma at exactly 4.1.2, on whose inner ways this rests.
- 660a503: The guide says where to set the tokens so that the legend has them too, which lines of SvelteKit's configuration keep its own element for route changes working under a strict policy, and where all English words stand for a translation.
- 030b040: A `force` layout waits while its graph is hidden, as by `display: none`, and goes on when it is shown. `toPng()` with `prefers-reduced-motion`, which waits for the end of such a layout, so waits until the graph is shown.
- 56a255e: In `GraphView` a `layout`, `draggable` or `controls` that is `null` now takes its default, as `undefined` does; before, `null` as the layout drew nothing, and the other two were off.
- 44fbe54: A node that is dragged out of the drawing and let go there no longer looks as if the pointer were still over it.
- ce532f4: The README and the guide show how to link the graph with a table, such as SvelteDT.
- 5884965: A graph that is flown to a node while its panel slides open, at the moment when the drawing is 60 pixels high, no longer stays empty for good. On a slow machine a graph in a panel that slides open is laid out for the size at which the panel stops, and no longer for one on its way.
- 3b09d1c: A click, a long press and a secondary click count for what was pressed, also where what the page shows on `oncurrent` has pushed the drawing away from under the pointer; before, the click was lost, and the menu was that of what was there by then.
- d946ceb: `force` lays out a small graph with more than 300 edges sooner: it no longer tries places for each node there. In the graph as text a long name stands in full in its node's own entry, and by its first 200 characters in those of its neighbours.
- ff64493: Names no longer run over their ground, their neighbours or the edge of the view in a page whose language has another font for
  the same letters, as Japanese has, or that sets its letters apart: the layout measured them as in no page at all.
- 2bb96e8: The first picture of a large graph comes earlier: its names are measured once, and the graph is read once to find room for
  them and to place them.
- c6c7e14: The guide says which browsers draw the graph on a machine without a graphics card, how fast, and which settings decide it.
- ab9bb7b: On Windows the first picture of a graph comes in about 1.4 seconds instead of more than 6 (Chrome on a machine without a graphics card, 99 nodes, in every layout). All lines of edges are now one short program for the graphics card, where each kind had its own. They look and run as before.
- 946b3bf: A tap with a pen on a tablet, whose browser sends the events of a finger for it as well, is one click and no longer two.
- 977beb7: The links in the README of the installed package lead to the repository; before, they led to files that are not in the package.
- 38c9602: `relayout()` in the same step in which the application gives the graph another size lays it out for that size, also where an effect of the application's own sets it after the graph's. Until now it could be laid out for the size it had before.
- 62d647a: What `GraphSearch` says of its matches, as how many there are, stands under the field over the page, with the matches below it, and no longer moves what is beside the search. In a drawing less than 534 pixels wide the overview map takes three tenths of the width, and its height goes with its width. A rule of yours for `.skg-minimap` that sets both holds as before; where it sets one of them, set the other too.
- 100f467: When the drawing gets another size, as by a divider that is dragged, each frame has the graph and its names for that size. Until now many frames had stretched names and no graph, and a graph that was shown again came with an empty frame and one with lines too heavy.

## 0.1.0

### Minor Changes

- The first release: a graph view for Svelte 5 and SvelteKit that draws knowledge graphs, ontologies and terminologies.
  - `GraphView` draws labelled nodes and directed edges with WebGL2, styled for all, by type or one by one, and has the same graph as text below the drawing. Where a browser has no WebGL2 the text stands alone.
  - Five layouts, `force`, `hierarchy`, `radial`, `concentric` and `grid`, a default, `auto`, that chooses among the first three by the data, and functions of the application's own. A graph that grows or shrinks keeps its picture.
  - Labels in every script. Those of nodes at rest do not lie over each other or over nodes. They are plain, on a ground of their own (`pills`) or off.
  - Selection, a spotlight, hidden types, dragged nodes, menus, `flyTo()` and a PNG picture by `toPng()`.
  - The drawing works by keyboard. Every word can be replaced.
  - `GraphSearch`, `GraphLegend`, `GraphLayoutChooser` and `GraphMenu`, to place where the application likes, and `GraphMinimap`, an overview map that lies over the drawing.
  - No exception in a strict content-security policy, and a server render that works.

  [The guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md) and [the API reference](https://github.com/hniedner/sveltekg/blob/main/docs/api/README.md) have the rest.
