# @coding_doc/sveltekg

## Variables

### GraphLayoutChooser

> `const` **GraphLayoutChooser**: `Component`

Chooses the layout. Its props are [GraphLayoutChooserProps](#graphlayoutchooserprops).

***

### GraphLegend

> `const` **GraphLegend**: `Component`

What the types of nodes and edges look like, and what the rules by column say. Its props are [GraphLegendProps](#graphlegendprops).

***

### GraphMenu

> `const` **GraphMenu**: `Component`

A menu for a node, an edge or the background. Its props are [GraphMenuProps](#graphmenuprops).

***

### GraphMinimap

> `const` **GraphMinimap**: `Component`

The overview map: the whole graph and the part in view. A child of [GraphView](#graphview); it takes no props.

***

### GraphSearch

> `const` **GraphSearch**: `$$IsomorphicComponent`

A field that finds nodes by their label or id, and edges by their label or type. Its props are [GraphSearchProps](#graphsearchprops).

***

### GraphView

> `const` **GraphView**: `$$IsomorphicComponent`

The graph, drawn and as text. Its props are [GraphViewProps](#graphviewprops); [the guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#methods) has its methods.

## Functions

### findNodes()

> **findNodes**\<`Node`\>(`nodes`, `query`, `limit?`): [`FoundNodes`](#foundnodes)\<`Node`\>

The nodes whose label or id contains the query in its first 1,000 characters, whatever the case, the accents and the
characters that show nothing, as a soft hyphen. A label that starts with it comes first, then one with a word that
does, then one that contains it, then the ids; else they keep the data's order.

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode)

#### Parameters

##### nodes

readonly `Node`[]

##### query

`string`

##### limit?

`number`

#### Returns

[`FoundNodes`](#foundnodes)\<`Node`\>

***

### readLook()

> **readLook**(`text`): `object`

Reads the text of a look, from `writeLook` or from anywhere: pass it on to `GraphView` as `{...look}`. What cannot be used is
left out and stands in `issues`, also a field of a wrong name, which would do nothing. It throws where the rest would show
more than was saved, or mean something else: at another version, a `hidden` that is unclear, what is no look, more than 50
rules in a list, 1,000 styles by type or value, 100 issues or 262,144 letters

#### Parameters

##### text

`string`

#### Returns

##### issues

> **issues**: [`LookIssue`](#lookissue)[]

What could not

##### look

> **look**: [`GraphLook`](#graphlook)

What could be used, for `GraphView`

***

### writeLook()

> **writeLook**(`look`): `string`

A look as text, for `readLook`. It throws where something of it would not come back the same: a layout function, the ids in
`center`, a `Set`, a field that no look has. What is `undefined` is not written

#### Parameters

##### look

[`GraphLook`](#graphlook)

#### Returns

`string`

## Interfaces

### EdgeStyle

How an edge is drawn

#### Properties

##### color

> `readonly` **color**: [`GraphColor`](#graphcolor)

The colour of its line and arrow

##### ~~curved?~~

> `readonly` `optional` **curved?**: `boolean`

Whether it is bent to one side. `path` goes before it

###### Deprecated

Say `path: "curved"`

##### line

> `readonly` **line**: [`LineKind`](#linekind)

The head of its arrow is whole in each, and a loop is always solid

##### path?

> `readonly` `optional` **path?**: [`LinePath`](#linepath)

The way of its line, which goes before that of the layout. Without it an edge runs as its layout has it. A chosen way
goes round no node

##### width

> `readonly` **width**: `number`

In pixels from 0.01 to 50 or 0, where there is room, as the `size` of a node

***

### FoundNodes

What a search has found

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

#### Properties

##### matches

> `readonly` **matches**: readonly `Node`[]

The application's own nodes, the best first

##### total

> `readonly` **total**: `number`

How many there are, also beyond the limit

***

### GraphEdge

A directed edge between two nodes, named by their ids. `type` selects its style.

#### Properties

##### data?

> `readonly` `optional` **data?**: `unknown`

The application's own; the component reads the columns that a rule or a `box` of `graphStyle` names, and no other

##### id?

> `readonly` `optional` **id?**: `string`

Names the line, as for `selectedEdges` and `pointedEdge`: two edges that differ in their id alone are two lines. A
text of less than 16,384 letters

##### label?

> `readonly` `optional` **label?**: `string`

Its text; the graph as text names the relation by it, or without one by the words for its `type` in `typeLabels`

##### source

> `readonly` **source**: `string`

The `id` of the node it comes from

##### target

> `readonly` **target**: `string`

The `id` of the node it leads to

##### type?

> `readonly` `optional` **type?**: `string`

Selects its style and its legend entry, and what `hierarchy` ranks along

***

### GraphHiddenTypes

The types that are not shown: what `hidden` of `GraphView` and of `GraphLegend` takes

#### Properties

##### edge?

> `readonly` `optional` **edge?**: readonly `string`[]

Those of edges

##### node?

> `readonly` `optional` **node?**: readonly `string`[]

Those of nodes

***

### GraphLayoutChooserMessages

The words of the part that chooses the layout

#### Properties

##### automatic

> `readonly` **automatic**: (`name`, `auto`) => `string`

The option for `auto` once it is known which layout that is, of that one's name and its own

###### Parameters

###### name

`string`

###### auto

`string`

###### Returns

`string`

##### label

> `readonly` **label**: `string`

The label of the choice

##### names

> `readonly` **names**: [`SomeOf`](#someof)\<`Record`\<[`GraphLayout`](#graphlayout), `string`\>\>

Those that are missing keep their own

***

### GraphLayoutChooserProps

What `GraphLayoutChooser` takes

#### Properties

##### layout

> **layout**: [`GraphLayout`](#graphlayout) \| `undefined`

The current layout. The application holds it: a choice changes nothing by itself. Undefined where it is none of
those that are offered, as one of the application's own

##### layouts

> **layouts**: readonly [`GraphLayout`](#graphlayout)[]

What is offered, in this order; the current layout belongs to it

##### messages?

> `optional` **messages?**: [`SomeOf`](#someof)\<[`GraphLayoutChooserMessages`](#graphlayoutchoosermessages)\>

Replaces the component's own words, each on its own

##### onchoose

> **onchoose**: (`layout`) => `void`

A layout was chosen: the application passes it on as `layout`

###### Parameters

###### layout

[`GraphLayout`](#graphlayout)

###### Returns

`void`

##### resolved?

> `optional` **resolved?**: [`ResolvedLayout`](#resolvedlayout)

What `auto` stands for, as `GraphView` reports it by `onlayout`

***

### GraphLegendEntry

A type in the legend

#### Properties

##### kind

> `readonly` **kind**: `"node"` \| `"edge"`

Whether it is a type of nodes or of edges

##### type

> `readonly` **type**: `string`

The type itself, not its text

***

### GraphLegendMessages

The words of the legend: its name, and that of each list

#### Properties

##### blank

> `readonly` **blank**: `string`

A type, or a value of a rule, that is an empty text: of a type, what has none

##### edges

> `readonly` **edges**: `string`

The heading of the edge types

##### label

> `readonly` **label**: `string`

The accessible name of the legend

##### nodes

> `readonly` **nodes**: `string`

The heading of the node types

##### scale

> `readonly` **scale**: (`from`, `to`) => `string`

What a scale runs between: the two numbers of its `domain`

###### Parameters

###### from

`number`

###### to

`number`

###### Returns

`string`

***

### GraphLegendProps

What `GraphLegend` takes

#### Properties

##### edgeTypes?

> `optional` **edgeTypes?**: readonly `string`[]

As `nodeTypes`, for edges

##### graphStyle?

> `optional` **graphStyle?**: [`GraphStyle`](#graphstyle-2)

The same as `GraphView` has

##### hidden?

> `optional` **hidden?**: [`GraphHiddenTypes`](#graphhiddentypes)

The types that are not shown. The application holds them, and gives them to `GraphView` too

##### messages?

> `optional` **messages?**: [`SomeOf`](#someof)\<[`GraphLegendMessages`](#graphlegendmessages)\>

Replaces the component's own words, each on its own

##### nodeTypes?

> `optional` **nodeTypes?**: readonly `string`[]

What is listed, in this order. By default the types that `graphStyle` has a style for

##### ontoggle?

> `optional` **ontoggle?**: (`entry`) => `void`

With it each entry of a type is a button that shows and hides that type, and those of rules are none; it changes nothing by itself

###### Parameters

###### entry

[`GraphLegendEntry`](#graphlegendentry)

###### Returns

`void`

##### typeLabels?

> `optional` **typeLabels?**: [`GraphTypeLabels`](#graphtypelabels)

The text of a type, which is the type itself where there is none. `GraphView` takes the same

***

### GraphLook

The look of a graph as plain data, to be stored by `writeLook` and read by `readLook`. Its names are those of the props of
`GraphView`. What belongs to the data, as ids and places, is not in it

#### Properties

##### controls?

> `readonly` `optional` **controls?**: `boolean` \| `"below"`

Whether the drawing has its buttons, and whether they stand below it

##### draggable?

> `readonly` `optional` **draggable?**: `boolean`

Whether nodes can be dragged

##### gestures?

> `readonly` `optional` **gestures?**: `"drawing"` \| `"shared"`

Whose the wheel and one finger are

##### graphStyle?

> `readonly` `optional` **graphStyle?**: [`GraphStyle`](#graphstyle-2)

With at most 50 rules for nodes and 50 for edges

##### hidden?

> `readonly` `optional` **hidden?**: [`GraphHiddenTypes`](#graphhiddentypes)

The types that are not shown. A text in which it is unclear is refused

##### labels?

> `readonly` `optional` **labels?**: `"off"` \| `"plain"` \| `"pills"`

How the names of the nodes are written

##### layout?

> `readonly` `optional` **layout?**: [`GraphLayout`](#graphlayout)

One by its name: a function of the application's own is no data

##### layoutOptions?

> `readonly` `optional` **layoutOptions?**: `Omit`\<[`LayoutOptions`](#layoutoptions-2), `"center"`\>

Without `center`, which has ids

##### typeLabels?

> `readonly` `optional` **typeLabels?**: [`GraphTypeLabels`](#graphtypelabels)

The words for the types

***

### GraphMenuItem

What a menu offers

#### Properties

##### disabled?

> `readonly` `optional` **disabled?**: `boolean`

It is shown, and does nothing

##### label

> `readonly` **label**: `string`

Its text

##### onselect

> `readonly` **onselect**: () => `void`

It was chosen: called after the menu's `onclose`, with the focus back where it was

###### Returns

`void`

***

### GraphMenuProps

What `GraphMenu` takes

#### Properties

##### at

> **at**: [`MenuPoint`](#menupoint) \| `undefined`

Where it opens; undefined while it is closed

##### items

> **items**: readonly [`GraphMenuItem`](#graphmenuitem)[]

What it offers, in this order

##### label

> **label**: `string`

The accessible name of the menu, as the node's it is for

##### onclose

> **onclose**: () => `void`

It is to be closed: by Escape or Tab, a press elsewhere, a scroll, another size of the window, or because an item was chosen. The application holds `at`

###### Returns

`void`

***

### GraphNode

A node of the graph. `type` selects its style and its legend entry; `data` is the application's own. An application may
pass nodes of a type of its own that has these fields: every callback hands them back as that type.

#### Properties

##### data?

> `readonly` `optional` **data?**: `unknown`

The application's own; the component reads the columns that a rule or a `box` of `graphStyle` names, and no other

##### id

> `readonly` **id**: `string`

Names the node; no other has it

##### label

> `readonly` **label**: `string`

Its text in the drawing, for its button and in the graph as text

##### type?

> `readonly` `optional` **type?**: `string`

Selects its style and its legend entry. The words for it are in `typeLabels`

***

### GraphPlace

Where a node stands, in units of the layout's own; `y` grows upwards

#### Properties

##### x

> `readonly` **x**: `number`

##### y

> `readonly` **y**: `number`

***

### GraphSearchMessages

The words of the search

#### Properties

##### caseSensitive

> `readonly` **caseSensitive**: `string`

The switch by which capital and small letters, and accents, have to be as typed

##### count

> `readonly` **count**: (`shown`, `total`) => `string`

Announced: how many of the nodes that match are shown, of how many

###### Parameters

###### shown

`number`

###### total

`number`

###### Returns

`string`

##### countEdges

> `readonly` **countEdges**: (`shown`, `total`) => `string`

The same of the edges, said after it

###### Parameters

###### shown

`number`

###### total

`number`

###### Returns

`string`

##### edges

> `readonly` **edges**: `string`

The heading of the edges

##### exact

> `readonly` **exact**: `string`

The switch by which the whole text has to be the query

##### label

> `readonly` **label**: `string`

The label of the field where nodes alone are searched

##### labelWithEdges

> `readonly` **labelWithEdges**: `string`

The same where edges are searched too

##### more

> `readonly` **more**: (`count`) => `string`

The last entry of a list that is not complete: how many come with it

###### Parameters

###### count

`number`

###### Returns

`string`

##### nodes

> `readonly` **nodes**: `string`

The heading of the nodes, where edges are searched too

##### none

> `readonly` **none**: `string`

Announced and shown where no node matches

##### noneWithEdges

> `readonly` **noneWithEdges**: `string`

The same where edges are searched too, and none of both matches

***

### GraphSearchProps

What `GraphSearch` takes

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

#### Properties

##### edges?

> `optional` **edges?**: readonly `Edge`[]

Searched too where `onchooseedge` is given, by their label and by their type in the words of `typeLabels`: usually the
array `GraphView` has, without the edges that its `showEdge` hides. An edge is found if both its nodes are in `nodes`

##### limit?

> `optional` **limit?**: `number`

How many matches are shown at first, 10 by default: of nodes and edges together. An entry at the end shows more

##### messages?

> `optional` **messages?**: [`SomeOf`](#someof)\<[`GraphSearchMessages`](#graphsearchmessages)\>

Replaces the component's own words, each on its own

##### nodes

> **nodes**: readonly `Node`[]

What is searched: usually the array `GraphView` has, without the nodes that its `showNode` hides

##### onchoose

> **onchoose**: (`node`) => `void`

Hears of the application's own node. What follows, as to select it and to fly to it, is the application's

###### Parameters

###### node

`Node`

###### Returns

`void`

##### onchooseedge?

> `optional` **onchooseedge?**: (`edge`) => `void`

Hears of the application's own edge. What follows, as to bring its nodes into view, is the application's

###### Parameters

###### edge

`Edge`

###### Returns

`void`

##### switches?

> `optional` **switches?**: `boolean`

Offers the user two switches, off at first: only what is the query as a whole, and only what has its capital and small
letters and accents

##### typeLabels?

> `optional` **typeLabels?**: [`GraphTypeLabels`](#graphtypelabels)

The words for the types of the edges, as `GraphView` takes them

***

### GraphStyle

The look of a graph. A type's style goes over the one for all, field by field, and the rules over both, a later one over an earlier. Another look, for a dark page say, is
another object.

#### Properties

##### edge?

> `readonly` `optional` **edge?**: [`SomeOf`](#someof)\<[`EdgeStyle`](#edgestyle)\>

For all edges

##### edgeRules?

> `readonly` `optional` **edgeRules?**: readonly [`EdgeRule`](#edgerule)[]

By the columns of the edges

##### edgeTypes?

> `readonly` `optional` **edgeTypes?**: `Readonly`\<`Record`\<`string`, [`SomeOf`](#someof)\<[`EdgeStyle`](#edgestyle)\> & `object`\>\>

By the `type` of an edge. A type alone can also have `mark: "struck"`, for a relation that does not hold, whose name
must itself say "not": two strokes then cross its lines

##### node?

> `readonly` `optional` **node?**: [`SomeOf`](#someof)\<[`NodeStyle`](#nodestyle-1)\>

For all nodes

##### nodeRules?

> `readonly` `optional` **nodeRules?**: readonly [`NodeRule`](#noderule)[]

By the columns of the nodes

##### nodeTypes?

> `readonly` `optional` **nodeTypes?**: `Readonly`\<`Record`\<`string`, [`SomeOf`](#someof)\<[`NodeStyle`](#nodestyle-1)\> & `object`\>\>

By the `type` of a node. A type alone can also have a `box`: its nodes are then boxes with their names inside, on
which `shape` and `size` do nothing. A graph whose data have a node with a box is drawn to scale as a whole

##### states?

> `readonly` `optional` **states?**: `object`

What a state changes, over every other style: muted, then hovered, then selected

###### edge?

> `readonly` `optional` **edge?**: [`SomeOf`](#someof)\<`Record`\<`"selected"` \| `"hovered"` \| `"muted"`, [`SomeOf`](#someof)\<`Pick`\<[`EdgeStyle`](#edgestyle), `"color"` \| `"width"`\>\>\>\>

###### node?

> `readonly` `optional` **node?**: [`SomeOf`](#someof)\<`Record`\<`"selected"` \| `"hovered"` \| `"muted"`, [`SomeOf`](#someof)\<[`NodeStyle`](#nodestyle-1)\>\>\>

***

### GraphTypeLabels

The words for the types of nodes and edges, by the types; their first 200 letters are used. One without any is called as it is

#### Properties

##### edge?

> `readonly` `optional` **edge?**: `Readonly`\<`Record`\<`string`, `string`\>\>

By the `type` of an edge

##### node?

> `readonly` `optional` **node?**: `Readonly`\<`Record`\<`string`, `string`\>\>

By the `type` of a node

***

### GraphViewMessages

The component's own words. An application replaces any of them, for example to translate them. The English ones, and those
of the other parts, are in `dist/messages.js` of the package

#### Properties

##### actions

> `readonly` **actions**: (`label`) => `string`

In the text, the name of the button for a node's menu, which `onnodecontextmenu` opens

###### Parameters

###### label

`string`

###### Returns

`string`

##### arranging

> `readonly` **arranging**: `string`

In place of a graph whose layout takes a while, for users who prefer reduced motion or have no graphics card

##### arriving

> `readonly` **arriving**: (`relation`) => `string`

As `leaving`, before the nodes from which such edges come

###### Parameters

###### relation

`string` \| `undefined`

###### Returns

`string`

##### asText

> `readonly` **asText**: (`nodeCount`, `edgeCount`) => `string`

The summary of the graph as text

###### Parameters

###### nodeCount

`number`

###### edgeCount

`number`

###### Returns

`string`

##### controls

> `readonly` **controls**: `string`

The name of the group of buttons over the drawing, and theirs

##### drawing

> `readonly` **drawing**: (`label`, `nodeCount`, `edgeCount`) => `string`

The accessible name of the drawing; `label` is the graph's own

###### Parameters

###### label

`string`

###### nodeCount

`number`

###### edgeCount

`number`

###### Returns

`string`

##### edge

> `readonly` **edge**: (`source`, `relation`, `target`) => `string`

In the text, the name of the button for an edge, which `onedgeclick` adds: the whole statement. `relation` is its
label, or its type as `typeLabels` has it, if it has one

###### Parameters

###### source

`string`

###### relation

`string` \| `undefined`

###### target

`string`

###### Returns

`string`

##### empty

> `readonly` **empty**: `string`

In place of a graph without nodes. This and the next six are told by a screen reader when they come

##### failed

> `readonly` **failed**: `string`

In place of a drawing that could not be loaded or started

##### fit

> `readonly` **fit**: `string`

The button that shows the whole graph

##### keys

> `readonly` **keys**: `string`

Describes the keys that work on the drawing, for assistive technology

##### leaving

> `readonly` **leaving**: (`relation`) => `string`

In the text, before the nodes to which edges with this relation lead: their label, or their type as `typeLabels` has
it, if they have one

###### Parameters

###### relation

`string` \| `undefined`

###### Returns

`string`

##### lost

> `readonly` **lost**: `string`

Over a drawing the browser has taken away, as it does when a page holds too many; it may come back

##### menuKeys

> `readonly` **menuKeys**: `string`

Follows `keys` where the application listens to `onnodecontextmenu`

##### node

> `readonly` **node**: (`label`, `type`) => `string`

The name of the button over the current node, and in the text that of a node with its type where not all have the same.
`type` is given as `typeLabels` has it. Never answer an empty text: a node's label may be empty

###### Parameters

###### label

`string`

###### type

`string` \| `undefined`

###### Returns

`string`

##### overview

> `readonly` **overview**: `string`

The name of `GraphMinimap`

##### refused

> `readonly` **refused**: `string`

In place of a graph of which `hidden`, `showNode` or `showEdge` does not say what is to be hidden

##### selected

> `readonly` **selected**: (`label`) => `string`

In the text, the name of a node that is selected, where it is no button, which says so itself; and that of the node
that a chosen edge leads to, where the edge has no button

###### Parameters

###### label

`string`

###### Returns

`string`

##### slow

> `readonly` **slow**: `string`

Over the drawing in a browser that has WebGL2 only without a graphics card: no layout settles in view, and buttons,
keys and methods move the view at once

##### toEnd

> `readonly` **toEnd**: `string`

The button before a long text, which leads past all of its buttons

##### toStart

> `readonly` **toStart**: `string`

The button after a long text, which leads back to its summary, where it can be closed

##### unsupported

> `readonly` **unsupported**: `string`

In place of the drawing in a browser without WebGL2

##### zoomIn

> `readonly` **zoomIn**: `string`

The button that brings the view closer

##### zoomOut

> `readonly` **zoomOut**: `string`

The button that takes the view further away

***

### GraphViewProps

What `GraphView` takes. `Node` and `Edge` are the application's own types

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

#### Properties

##### children?

> `optional` **children?**: `Snippet`\<\[\]\>

Lies over the drawing, where there can be one: `GraphMinimap`, or elements of the application's own

##### controls?

> `optional` **controls?**: `boolean` \| `"below"`

The buttons to zoom and to show the whole graph: over the drawing with `true`, the default, or in a line under it, where
they cover nothing, with `below`. `false` takes them away

##### draggable?

> `optional` **draggable?**: `boolean`

Whether a node can be dragged; it then stays there until the next layout. True by default

##### edges

> **edges**: readonly `Edge`[]

As `nodes`. An edge needs both its nodes

##### edgeStyle?

> `optional` **edgeStyle?**: (`edge`) => [`SomeOf`](#someof)\<[`EdgeStyle`](#edgestyle)\> \| `undefined`

An edge's own style, over the graph's, as `nodeStyle`

###### Parameters

###### edge

`Edge`

###### Returns

[`SomeOf`](#someof)\<[`EdgeStyle`](#edgestyle)\> \| `undefined`

##### gestures?

> `optional` **gestures?**: `"drawing"` \| `"shared"`

Whose the wheel and one finger are. `drawing`, the default: they zoom and move the view, and over it the page does
not scroll. `shared`: they scroll the page, as a pen does; the wheel zooms with Ctrl or Cmd held, two fingers move and zoom the
view, and nodes are dragged with the mouse only. Choose `shared` where the view lies in a page that scrolls, above
all on a phone: one finger that comes down on the drawing would not get past it. It may change at any time

##### graphStyle?

> `optional` **graphStyle?**: [`GraphStyle`](#graphstyle-2)

The look of the graph, for all nodes and edges and by type. As with `nodes`, another object or function is another
look, which costs work: keep one while it says the same. This holds for the callbacks that answer for a node or
an edge too

##### height?

> `optional` **height?**: `"content"`

`content`: the drawing of a graph with a box is as high as all of it needs at 1:1, and at most `--skg-max-height`, 80 %
of the window by default. A graph that needs more begins at its root, or at its top if it has several, at 1:1 or as
large as its width allows, and the user moves the view or has the button show the whole. Until the graph is laid out,
without a box, and by default the height is `--skg-height`; where that is a percentage it always is

##### hidden?

> `optional` **hidden?**: [`GraphHiddenTypes`](#graphhiddentypes)

Hides the nodes and the edges of these types, beside `showNode` and `showEdge`: what one of the three hides is hidden. `GraphLegend`
takes the same object. Missing or `null`, it hides nothing. Where it is unclear, as with a field of another name, an object of a class, or anything but an
array or a `Set` of types, nothing of the graph is shown, and `ondataissue` hears of `failed-filter`. It protects nothing: the page has all the data

##### label

> **label**: `string`

The accessible name of the graph

##### labels?

> `optional` **labels?**: `"off"` \| `"plain"` \| `"pills"`

How the names of the nodes are written over the drawing, `plain` by default. `off`: only those of the hovered node,
the one the keyboard is on, the selected ones and the spotlit ones; boxes keep the text in them. `pills`: each on a rounded ground in a tint of its node's colour,
which may cover lines where there is no free ground

##### layout?

> `optional` **layout?**: [`GraphLayout`](#graphlayout) \| [`LayoutFunction`](#layoutfunction)\<`Node`, `Edge`\>

How the nodes are arranged, `auto` by default. The graph is laid out when the layout or an option it reads
changes in value, by `relayout()`, and when it is another graph: one that shares no two nodes with the last. When
it grows or shrinks, `hierarchy` and `radial` keep their shape around the node that got or lost the most
neighbours, which stays; `force` settles from where the nodes are; under `concentric` and `grid` nodes stay, and
new ones go near their neighbours. A function is a layout of the application's own, moved as `hierarchy` is when
the graph grows. While its first answer is awaited a notice stands in place of the graph

##### layoutOptions?

> `optional` **layoutOptions?**: [`LayoutOptions`](#layoutoptions-2)

What the layouts read besides the graph

##### messages?

> `optional` **messages?**: [`SomeOf`](#someof)\<[`GraphViewMessages`](#graphviewmessages)\>

Replaces the component's own words, each on its own

##### nodes

> **nodes**: readonly `Node`[]

Another array is other data. Keep one while the data stays: an inline `[]` is another on every update

##### nodeStyle?

> `optional` **nodeStyle?**: (`node`) => [`SomeOf`](#someof)\<[`NodeStyle`](#nodestyle-1)\> \| `undefined`

A node's own style, over the graph's. What it says must also be in the node's data as text: a style alone does
not reach the graph as text, nor a reader who cannot tell the colours apart.

###### Parameters

###### node

`Node`

###### Returns

[`SomeOf`](#someof)\<[`NodeStyle`](#nodestyle-1)\> \| `undefined`

##### onbackgroundclick?

> `optional` **onbackgroundclick?**: () => `void`

A click beside the nodes and edges

###### Returns

`void`

##### onbackgroundcontextmenu?

> `optional` **onbackgroundcontextmenu?**: (`at`) => `void`

As `onedgecontextmenu`, beside the nodes and edges

###### Parameters

###### at

[`MenuPoint`](#menupoint)

###### Returns

`void`

##### oncurrent?

> `optional` **oncurrent?**: (`node`) => `void`

Hears which node the keys act on: when the focus arrives in the drawing and when it goes to another node, by the
keyboard or a press. Also when that node is no longer drawn while the focus is in the drawing: then of the nearest one,
to which the focus goes. So it does not always follow what the user does; compare before you write it into a state that
comes back to the graph

###### Parameters

###### node

`Node`

###### Returns

`void`

##### ondataissue?

> `optional` **ondataissue?**: (`issue`) => `void`

Hears of what in the data and styles is not drawn as given, once for each data. Without it, development builds
warn in the console.

###### Parameters

###### issue

[`DataIssue`](#dataissue)\<`Node`, `Edge`\>

###### Returns

`void`

##### onedgeclick?

> `optional` **onedgeclick?**: (`edge`, `click`) => `void`

Called with the application's own edge object when its line in the drawing is clicked, for both clicks of a double
click too, or its button in the graph as text, which this adds. A double click on a line zooms

###### Parameters

###### edge

`Edge`

###### click

[`NodeClick`](#nodeclick)

###### Returns

`void`

##### onedgecontextmenu?

> `optional` **onedgecontextmenu?**: (`edge`, `at`) => `void`

As `onnodecontextmenu`, of an edge: by the pointer alone

###### Parameters

###### edge

`Edge`

###### at

[`MenuPoint`](#menupoint)

###### Returns

`void`

##### onedgepoint?

> `optional` **onedgepoint?**: (`edge`) => `void`

Hears which edge's line the mouse or a pen is on, or undefined for none, once for each change, as `onnodepoint`
does for nodes: a finger and the keyboard do not count. A node over a line wins. It ends with undefined when the line
is gone or hidden. A line that stands for several edges which are alike is told anew once its first one is hidden

###### Parameters

###### edge

`Edge` \| `undefined`

###### Returns

`void`

##### onlayout?

> `optional` **onlayout?**: (`resolved`) => `void`

Hears which layout the nodes stand in, first and whenever it changes: what `auto` stands for, or the one named.
Undefined for one of the application's own. Not called where nothing is drawn

###### Parameters

###### resolved

[`ResolvedLayout`](#resolvedlayout) \| `undefined`

###### Returns

`void`

##### onnodeclick?

> `optional` **onnodeclick?**: (`node`, `click`) => `void`

Called with the application's own node object when its node in the drawing is clicked, for both clicks of a
double click too, or its name in the graph as text, which this makes a button

###### Parameters

###### node

`Node`

###### click

[`NodeClick`](#nodeclick)

###### Returns

`void`

##### onnodecontextmenu?

> `optional` **onnodecontextmenu?**: (`node`, `at`) => `void`

Asks for a menu of a node: by a secondary click, a long press, the menu key or Shift+F10 on the current node, or its
button in the graph as text, which this adds. The browser's own menu then stays away. `GraphMenu` is one for it

###### Parameters

###### node

`Node`

###### at

[`MenuPoint`](#menupoint)

###### Returns

`void`

##### onnodedblclick?

> `optional` **onnodedblclick?**: (`node`, `click`) => `void`

With it a double click on a node does not zoom

###### Parameters

###### node

`Node`

###### click

[`NodeClick`](#nodeclick)

###### Returns

`void`

##### onnodepoint?

> `optional` **onnodepoint?**: (`node`) => `void`

Hears which node is pointed at by now, or undefined for none, once for each change, for a passing mark in another view:
the node that the mouse or a pen has come to or that got the visible focus of the keyboard, whichever was last, and
the other one when that ends. A finger does not count, so let nothing depend on it. It also hears of a node without a
move of the user: of the one under a pointer that rests once a layout or a move of the view is at its end, and of
none when the node goes. So do not move the view from it

###### Parameters

###### node

`Node` \| `undefined`

###### Returns

`void`

##### pointedEdge?

> `optional` **pointedEdge?**: `string`

The `id` of an edge whose line looks as if the pointer were over it, with its name. It moves no view and is not told
to `onedgepoint`. An id that is unknown or hidden shows nothing

##### pointedNode?

> `optional` **pointedNode?**: `string`

The id of a node that looks as if the pointer were over it, for one that is pointed at in another view. It mutes
nothing, moves no view and is not told to `onnodepoint`. An id that is unknown or hidden shows nothing

##### selected?

> `optional` **selected?**: readonly `string`[]

The ids of the nodes drawn as selected. The application owns the selection: a click changes nothing by itself

##### selectedEdges?

> `optional` **selectedEdges?**: readonly `string`[]

The `id`s of the edges drawn as chosen, over the other lines and with their names, in this order where not all
names have room. The application owns the choice: a click changes nothing by itself. An id that is unknown or
hidden does nothing

##### showEdge?

> `optional` **showEdge?**: (`edge`) => `boolean`

Hides edges, as `showNode` does nodes

###### Parameters

###### edge

`Edge`

###### Returns

`boolean`

##### showNode?

> `optional` **showNode?**: (`node`) => `boolean`

Hides the nodes it answers false for, with their edges, from the drawing, the text and the counts. A hidden node
keeps its place, so hiding moves nothing. It answers `true` or `false` at once: `null` and nothing hide the node too. With
any other answer, as a number, a text or a promise, or where it throws, nothing of the graph is shown, but a sentence that
says so, and `ondataissue` hears of `failed-filter`. It is for what a user wants to see, and protects
nothing: the page has all the data, and `GraphSearch` finds what is in its own `nodes`.

###### Parameters

###### node

`Node`

###### Returns

`boolean`

##### spotlight?

> `optional` **spotlight?**: `string` \| readonly `string`[]

The id of a node: all but it, its neighbours and the edges among them is muted. Or a list of ids: all but these nodes
and the edges among them is muted, as for the way from one node to another. A list of which no node is in the graph,
or shown, mutes nothing

##### typeLabels?

> `optional` **typeLabels?**: [`GraphTypeLabels`](#graphtypelabels)

The words for the types of nodes and edges, as `GraphLegend` takes them; a type without any is called as it is. The
button over the current node says its node's, an edge without a `label` shows its own while it is hovered, and the
graph as text says both: of a node where not all have the same type. Another object has all drawn again, so keep one

***

### LayoutOptions

Each option is read by the layouts it names, and a change of it moves nothing under the others.

#### Properties

##### center?

> `readonly` `optional` **center?**: readonly `string`[]

For `radial`: the ids of the nodes in the middle. Unknown ids are left out; without a known one it is the node
with the most edges.

##### direction?

> `readonly` `optional` **direction?**: `"auto"` \| `"BT"` \| `"TB"` \| `"LR"` \| `"RL"`

For `hierarchy`: where an edge leads, from its source to its target. With edges from child to parent `BT`, bottom to
top, has the parents on top, and `RL` has them at the left. `auto`, the default, goes by the shape of the view: it is
the one of these two in which the whole graph with room for its names is seen larger there, and `RL` where they are
alike. With edges from parent to child `TB` and `LR` draw the same pictures.

##### hierarchyTypes?

> `readonly` `optional` **hierarchyTypes?**: readonly `string`[]

For `hierarchy`, `radial` and `auto`: the types of the edges that rank. Without it `hierarchy` and `radial` rank along every edge

***

### LayoutRoom

How large the nodes are and what there is room for, for a layout of the application's own

#### Properties

##### sizeOf

> `readonly` **sizeOf**: (`id`) => `object`

In pixels at 1:1: a box as large as it is drawn, any other node twice its `size`; 0 by 0 for an id that no node has

###### Parameters

###### id

`string`

###### Returns

###### height

> `readonly` **height**: `number`

In pixels at 1:1

###### width

> `readonly` **width**: `number`

In pixels at 1:1

##### view

> `readonly` **view**: `object`

What the graph can fill when it is seen whole at 1:1

###### height

> `readonly` **height**: `number`

In pixels

###### width

> `readonly` **width**: `number`

In pixels

***

### LookIssue

What `readLook` has left out of a look

#### Properties

##### field

> `readonly` **field**: `string`

Where it stood, as `graphStyle.nodeTypes.organ.color` or `graphStyle.nodeRules[1].by`. It may hold names from the text: show it as text

##### value

> `readonly` **value**: `unknown`

What stood there

***

### MenuPoint

Where a menu opens, in the window's pixels, as `clientX` and `clientY` of an event

#### Properties

##### x

> `readonly` **x**: `number`

##### y

> `readonly` **y**: `number`

***

### NodeBox

How the nodes of a type look as boxes with their names inside. `{}` is enough for one

#### Properties

##### maxLines?

> `readonly` `optional` **maxLines?**: `number`

The name stands on so many lines at most, from 1 to 50, and what is over is cut with "…". By default a name of up to
1,000 characters stands whole, on as many lines as it needs. The note does not count

##### maxWidth?

> `readonly` `optional` **maxWidth?**: `number`

In pixels at 1:1, the padding included: from 40 to 400, 180 by default

##### noteBy?

> `readonly` `optional` **noteBy?**: `string`

A column whose text or number stands on a line of its own under the name, a field of the application's node or else
of its `data`. Up to 1,000 characters of it are never cut: the box grows beyond `maxWidth`

##### textColor?

> `readonly` `optional` **textColor?**: [`GraphColor`](#graphcolor)

By default black or white, whichever stands out more on the fill

***

### NodeClick

How a node was clicked

#### Properties

##### additive

> `readonly` **additive**: `boolean`

With Ctrl, Cmd or Shift held, which adds to a selection

***

### NodeStyle

How a node is drawn

#### Properties

##### borderColor

> `readonly` **borderColor**: [`GraphColor`](#graphcolor)

The colour of its border, seen where `borderWidth` is more than 0

##### borderWidth

> `readonly` **borderWidth**: `number`

In pixels from 0.01 to 200, inside the shape; 0 is no border

##### color

> `readonly` **color**: [`GraphColor`](#graphcolor)

What fills it

##### shape

> `readonly` **shape**: [`NodeShape`](#nodeshape)

Its outline

##### size

> `readonly` **size**: `number`

The radius in pixels, from 0.01 to 200. Where neighbours usually stand closer than 2.5 times the graph's own node style is
wide, all nodes, borders and edges are drawn smaller by one factor, down to dots of 2.5 pixels. A graph
without boxes that has up to 150 nodes, but more than about 5 in a small or 40 in a large drawing, is drawn at about
60 % while it is seen whole, and at full size a little closer. Nodes that are selected, hovered or in the spotlight stay near their size

***

### PictureOptions

What `toPng` is asked for

#### Properties

##### scale?

> `readonly` `optional` **scale?**: `number`

The picture's pixels to one of the page; 2 if it is not given. The whole of a graph with a box gets fewer where
the picture would have more than about 33 million, or more than the browser or the graphics card can make

##### surface?

> `readonly` `optional` **surface?**: `boolean`

On the drawing's surface, or with `false` on nothing

##### whole?

> `readonly` `optional` **whole?**: `boolean`

The whole graph instead of what is in view. A graph with a box is as large as at 1:1, whatever the size of the
drawing, any other as `fit` would show it

***

### ScaleRule

From the numbers of a column, or texts such as `"12"`, `"-0.5"` and `"1e5"`, to a size, a width or a colour

#### Extends

- `RuleBy`

#### Type Parameters

##### Style

`Style`

#### Properties

##### by

> `readonly` **by**: `string`

The column. A text, a number, a boolean or a BigInt in it counts; anything else leaves the lower style

###### Inherited from

`RuleBy.by`

##### domain

> `readonly` **domain**: readonly \[`number`, `number`\]

The two numbers between which the scale runs. A value beyond them has the look of the nearer one

##### label?

> `readonly` `optional` **label?**: `string`

The heading of the rule in the legend, in place of the column's name

###### Inherited from

`RuleBy.label`

##### range

> `readonly` **range**: \{ readonly \[Field in string \| number \| symbol\]?: readonly \[Style\[Field\], Style\[Field\]\] \}

What a field is at the one and at the other. Colours are mixed in between

##### values?

> `readonly` `optional` **values?**: `undefined`

Not beside `domain`

***

### ValueRule

A style for each value of a column

#### Extends

- `RuleBy`

#### Type Parameters

##### Style

`Style`

#### Properties

##### by

> `readonly` **by**: `string`

The column. A text, a number, a boolean or a BigInt in it counts; anything else leaves the lower style

###### Inherited from

`RuleBy.by`

##### domain?

> `readonly` `optional` **domain?**: `undefined`

Not beside `values`

##### label?

> `readonly` `optional` **label?**: `string`

The heading of the rule in the legend, in place of the column's name

###### Inherited from

`RuleBy.label`

##### range?

> `readonly` `optional` **range?**: `undefined`

Not beside `values`

##### values

> `readonly` **values**: `Readonly`\<`Record`\<`string`, [`SomeOf`](#someof)\<`Style`\>\>\>

By the value as text: 1 and `"1"` are one, and `true` is `"true"`. A value that is not here leaves the lower style

## Type Aliases

### DataIssue

> **DataIssue**\<`Node`, `Edge`\> = \{ `kind`: `"unusable-node"`; `node`: `unknown`; \} \| \{ `edge`: `unknown`; `kind`: `"unusable-edge"`; \} \| \{ `kind`: `"duplicate-node"`; `node`: `Node`; \} \| \{ `edge`: `Edge`; `kind`: `"unusable-edge-id"`; \} \| \{ `edge`: `Edge`; `kind`: `"duplicate-edge-id"`; \} \| \{ `edge`: `Edge`; `kind`: `"dangling-edge"`; \} \| \{ `kind`: `"unplaced-node"`; `node`: `Node`; \} \| \{ `error`: `unknown`; `kind`: `"failed-layout"`; \} \| \{ `error`: `unknown`; `kind`: `"failed-filter"`; \} \| \{ `error`: `unknown`; `kind`: `"failed-style"`; `of`: `Node` \| `Edge`; \} \| \{ `field`: `string`; `kind`: `"unusable-style"`; `of?`: `Node` \| `Edge`; `value`: `unknown`; \}

Something in the application's data or styles that is not drawn as given

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

#### Union Members

##### Type Literal

\{ `kind`: `"unusable-node"`; `node`: `unknown`; \}

No object, without an id, or its id, label or type cannot be read or written as text, or its id or type has 16,384 letters or more: it is left out. `nodes` itself where it is no list

***

##### Type Literal

\{ `edge`: `unknown`; `kind`: `"unusable-edge"`; \}

No object, or one of its fields cannot be read or written as text, or its type or label has 16,384 letters or more: it is left out. `edges` itself where it is no list

***

##### Type Literal

\{ `kind`: `"duplicate-node"`; `node`: `Node`; \}

Its id is taken: the first node with an id is drawn

***

##### Type Literal

\{ `edge`: `Edge`; `kind`: `"unusable-edge-id"`; \}

Its `id` is no text or number, or has 16,384 letters or more: it is drawn as an edge without one

***

##### Type Literal

\{ `edge`: `Edge`; `kind`: `"duplicate-edge-id"`; \}

Another edge, not the same once more, had its `id`: both are drawn

***

##### Type Literal

\{ `edge`: `Edge`; `kind`: `"dangling-edge"`; \}

One of its nodes is not in the data, as in a part of a larger graph

***

##### Type Literal

\{ `kind`: `"unplaced-node"`; `node`: `Node`; \}

The application's own layout gave it no usable place: it stands near its neighbours

***

##### Type Literal

\{ `error`: `unknown`; `kind`: `"failed-layout"`; \}

The application's own layout threw, rejected or answered no Map: the graph is laid out by `force`, or keeps its last picture where that cannot be loaded

***

##### Type Literal

\{ `error`: `unknown`; `kind`: `"failed-filter"`; \}

`showNode` or `showEdge` threw, or answered anything but true, false or nothing, or `hidden` is not two lists of types: nothing of the graph is shown

***

##### Type Literal

\{ `error`: `unknown`; `kind`: `"failed-style"`; `of`: `Node` \| `Edge`; \}

`nodeStyle` or `edgeStyle` threw for this node or edge, or a field of its answer did: it has the next lower style

###### error

> `readonly` **error**: `unknown`

###### kind

> `readonly` **kind**: `"failed-style"`

###### of

> `readonly` **of**: `Node` \| `Edge`

The one that the function was asked for

***

##### Type Literal

\{ `field`: `string`; `kind`: `"unusable-style"`; `of?`: `Node` \| `Edge`; `value`: `unknown`; \}

A colour that cannot be read, a size of 0, under 0.01 or over 200, a width over 50, an unknown shape, or a field that threw, with its error as the value: the next lower style's value is used

###### field

> `readonly` **field**: `string`

In the style of a type its place: `nodeTypes.organ.color`. Of a rule its place in the list, from 1 on, and the part of it: `nodeRules 2: domain`. `by` is a column that no node or edge has. It may hold names from the look: show it as text

###### kind

> `readonly` **kind**: `"unusable-style"`

###### of?

> `readonly` `optional` **of?**: `Node` \| `Edge`

The node or edge whose callback answered it; without one it is the graph's style

###### value

> `readonly` **value**: `unknown`

***

### EdgeRule

> **EdgeRule** = [`ValueRule`](#valuerule)\<[`EdgeStyle`](#edgestyle)\> \| [`ScaleRule`](#scalerule)\<`Pick`\<[`EdgeStyle`](#edgestyle), `"width"` \| `"color"`\>\>

The same for edges

***

### GraphColor

> **GraphColor** = `string` \| \{ `dark`: `string`; `light`: `string`; \}

`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, or `rgb()` or `rgba()` with commas: the drawing is no HTML, so CSS variables,
names and other functions mean nothing to it. Or a pair of such colours, of which the one is drawn on a light ground and
the other on a dark one, by what the drawing stands on

#### Union Members

`string`

***

##### Type Literal

\{ `dark`: `string`; `light`: `string`; \}

###### dark

> `readonly` **dark**: `string`

On a dark one

###### light

> `readonly` **light**: `string`

On a light ground

***

### GraphLayout

> **GraphLayout** = `"auto"` \| `"force"` \| `"hierarchy"` \| `"radial"` \| `"concentric"` \| `"grid"`

`auto` is `radial` where one node is joined to more than half of the others, three at least; otherwise `hierarchy`
where most edges are of the `hierarchyTypes` or all of them are nearly a tree; else `force`

***

### GraphLayoutChooser

> **GraphLayoutChooser** = `ReturnType`\<*typeof* [`GraphLayoutChooser`](#graphlayoutchooser-1)\>

Chooses the layout. Its props are [GraphLayoutChooserProps](#graphlayoutchooserprops).

***

### GraphLegend

> **GraphLegend** = `ReturnType`\<*typeof* [`GraphLegend`](#graphlegend-1)\>

What the types of nodes and edges look like, and what the rules by column say. Its props are [GraphLegendProps](#graphlegendprops).

***

### GraphMenu

> **GraphMenu** = `ReturnType`\<*typeof* [`GraphMenu`](#graphmenu-1)\>

A menu for a node, an edge or the background. Its props are [GraphMenuProps](#graphmenuprops).

***

### GraphMinimap

> **GraphMinimap** = `ReturnType`\<*typeof* [`GraphMinimap`](#graphminimap-1)\>

The overview map: the whole graph and the part in view. A child of [GraphView](#graphview); it takes no props.

***

### GraphSearch

> **GraphSearch**\<`Node`, `Edge`\> = `InstanceType`\<*typeof* [`GraphSearch`](#graphsearch-1)\>

A field that finds nodes by their label or id, and edges by their label or type. Its props are [GraphSearchProps](#graphsearchprops).

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

***

### GraphView

> **GraphView**\<`Node`, `Edge`\> = `InstanceType`\<*typeof* [`GraphView`](#graphview-1)\>

The graph, drawn and as text. Its props are [GraphViewProps](#graphviewprops); [the guide](https://github.com/hniedner/sveltekg/blob/main/docs/guide.md#methods) has its methods.

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

***

### LayoutFunction

> **LayoutFunction**\<`Node`, `Edge`\> = (`data`, `options`, `room`) => `ReadonlyMap`\<`string`, [`GraphPlace`](#graphplace)\> \| `PromiseLike`\<`ReadonlyMap`\<`string`, [`GraphPlace`](#graphplace)\>\>

A layout of the application's own: answers, or promises, where each node stands. It is given the application's own
objects, hidden ones too, `layoutOptions`, and `room`. Keep one function while the layout stays: another one is another
layout. With a box in the graph it is asked again when the size of a box or the width of the view changes

#### Type Parameters

##### Node

`Node` *extends* [`GraphNode`](#graphnode) = [`GraphNode`](#graphnode)

##### Edge

`Edge` *extends* [`GraphEdge`](#graphedge) = [`GraphEdge`](#graphedge)

#### Parameters

##### data

###### edges

readonly `Edge`[]

###### nodes

readonly `Node`[]

##### options

[`LayoutOptions`](#layoutoptions-2)

##### room

[`LayoutRoom`](#layoutroom)

#### Returns

`ReadonlyMap`\<`string`, [`GraphPlace`](#graphplace)\> \| `PromiseLike`\<`ReadonlyMap`\<`string`, [`GraphPlace`](#graphplace)\>\>

***

### LineKind

> **LineKind** = `"solid"` \| `"dashed"` \| `"dotted"`

The kind of an edge's line

***

### LinePath

> **LinePath** = `"straight"` \| `"curved"` \| `"horizontal"` \| `"vertical"`

The way of an edge's line. `"straight"` is straight, and bends round nothing. `"curved"` is bent to one side. `"horizontal"`
leaves a node level at the side that faces the other one and comes to that level, and `"vertical"` does so from above to
below or the other way. Where the two nodes leave no room for that between them, these two go over into a straight line

***

### NodeRule

> **NodeRule** = [`ValueRule`](#valuerule)\<[`NodeStyle`](#nodestyle-1)\> \| [`ScaleRule`](#scalerule)\<`Pick`\<[`NodeStyle`](#nodestyle-1), `"size"` \| `"color"`\>\>

How the nodes look by a column of the data: by its values, or on a scale

***

### NodeShape

> **NodeShape** = `"circle"` \| `"square"` \| `"diamond"` \| `"triangle"` \| `"octagon"` \| `"rectangle"`

The shape of a node

***

### ResolvedLayout

> **ResolvedLayout** = `Exclude`\<[`GraphLayout`](#graphlayout), `"auto"`\>

A layout of its own, which `auto` is not

***

### SomeOf

> **SomeOf**\<`Style`\> = `{ readonly [Field in keyof Style]?: Style[Field] }`

Some of a style's fields. One that is missing or undefined leaves what the next lower style says.

#### Type Parameters

##### Style

`Style`
