# 002: Drawing, data and layout libraries

Evaluated 2026-12-21. "Measured" means run here on that day; versions, dates and downloads are npm's.

## Drawing: sigma 4

- **Need:** draw a few thousand labelled nodes and typed, directed, possibly parallel edges, with node shapes, under
  `default-src 'self'; script-src 'self'; style-src 'self'`.
- **Candidates:** sigma 3.0.3 and sigma 4.1.2, both MIT, by the same three maintainers. An earlier component of the
  owner's runs on sigma 3 with node shapes in WebGL programs of its own, so other libraries were not compared.
- **Decision:** sigma `4.1.4`, exactly (4.1.2 until 2026-12-27); `@sigma/node-border` `~4.0.1` for borders, from the same
  repository and licence (MIT, no install script, published with provenance).
  - Version 4 (2026-10-08) has squares, diamonds, triangles, rounded rectangles, curved paths, self-loops, parallel
    edges and node and edge states built in. On version 3, last published 2026-04-30, the shapes would be shader
    programs we maintain, and curves a further package.
  - Policy, measured with a production build in Chromium, Firefox and WebKit: six shapes with borders, arrows, parallel
    edges and a loop are drawn without a violation. Sigma adds a `<style>` element only for the hint of its `gestureTarget`
    `"shared"`, and uses blob URLs only for SVG and HTML label attachments. The package keeps the gestures from sigma that
    would show the hint, which a browser test holds to, and has no such attachments.
  - 4.1.4 has the same shader sources as 4.1.2 (its built files compared). Both draw the test pages alike, no point further off than 2 of 255 in
    three engines. It also reads colours with spaces or percentages, moves a dragged node in the graph it shows by then, and after a pinch the finger that stays moves the view.
    What is said of 4.1.2 below was measured with that.
  - One version, not a range (2026-12-24): `src/lib/programs.ts` and `src/lib/label-programs.ts` rest on inner ways of
    sigma, and one that these tests have not seen may draw wrongly without an error. Another version is taken after this
    repository's tests ran on it. A range of patches comes back when the two files go, as when sigma makes its programs side
    by side and those of labels on first use by itself, which is proposed to it (https://github.com/jacomyal/sigma.js/issues/1587). 4.1.0 changed behaviour in a minor, so it takes no more than that.
- **Size:** the drawing part with sigma, graphology, borders and shapes is 113,972 bytes gzip (measured, before
  layouts); sigma alone is about 96 KB. Sigma 3 with arrows and curves is about 30 KB without the shape programs, so
  the two are not like for like.
- **Consequences:**
  - Sigma cannot be imported outside a browser (`WebGL2RenderingContext is not defined`), so one module imports it and
    is loaded by a dynamic import in the browser. A lint rule holds the boundary.
  - The library is 385 kB minified, 100 kB gzip. Vite warns above 500 kB, so it is a part of its own
    (`src/lib/sigma-parts.ts`), loaded at the same time as the package's own code that draws, with the layouts beside
    them, and the test site's build fails when a part has more than 470 kB. Which modules each part shares with others
    matters too: a bundler makes a file of each group of modules that two parts share, and small files compress badly.
  - The unit tests' simulated DOM has no WebGL, so the modules that call the library are left out of their coverage,
    and mutation tests that run them will not reach them either. The browser specs prove them, and ESLint holds them to
    a complexity of 1: they wire sigma to modules the unit tests measure and decide nothing. A test with a mocked sigma would prove the mock. When
    the rule cannot be met without contortion, Vitest's browser mode is the next step.
  - It needs WebGL 2, which every browser of the support floor has. Where it is switched off, the component shows a
    notice, and the graph as text stays.
  - Sigma makes twelve shader programs with each drawing, one after the other, and waits for the browser at each part of
    them. Two things of ours shorten that, with a browser spec for each that fails where another sigma does otherwise:
    - Seven are for sigma's labels of nodes, which the package does not draw. Six of them are put off until such a label is
      drawn, as sigma itself does with labels of edges (`src/lib/label-programs.ts`). It rests on one method,
      `getProgramInfo` of sigma's `Program`. For the seventh there is no way around.
    - The others are begun together when the context is made, by sigma's own generators, and handed to sigma as it asks
      (`src/lib/programs.ts`). It rests on the generators giving the same sources twice. The gain is Chromium's.

    With both there are 6 programs and 6 waits instead of 12 and 36 (counted, 4.1.2). First picture at 99 nodes in ms,
    medians, the ways in turns, a new browser each time:

    | Browser                               | Layout      | before | labels later | begun together | both  |
    | ------------------------------------- | ----------- | ------ | ------------ | -------------- | ----- |
    | Chrome 159, Windows, no graphics card | `hierarchy` | 7,201  | 6,960        | 5,050          | 4,824 |
    |                                       | `force`     | 7,698  | 7,427        | 5,619          | 5,416 |
    | Edge 159, Windows, no graphics card   | `hierarchy` | 7,230  | 6,968        | 5,143          | 5,053 |
    |                                       | `force`     | 7,010  | 6,867        | 4,936          | 4,795 |
    | Chromium, Apple M4 Max                | `hierarchy` | 319    | 274          | 232            | 226   |
    |                                       | `force`     | 253    | 219          | 166            | 168   |
    | Firefox, Apple M4 Max                 | `hierarchy` | 386    | 308          | 388            | 339   |
    |                                       | `force`     | 331    | 287          | 297            | 277   |
    | WebKit, Apple M4 Max                  | `hierarchy` | 285    | 249          | 279            | 250   |
    |                                       | `force`     | 176    | 139          | 155            | 152   |

    Windows: a virtual machine of GitHub's, Direct3D 11 through ANGLE, 11 runs. The M4 Max: 13 runs under a load of 12 to
    24, by which all are late; the spreads of Firefox and WebKit overlap. In Chromium's software drawing there no difference
    shows.
    The second alone, until the first picture, in ms: medians of 15 runs at 99 nodes and of 7 above, Chromium on an Apple M4 Max with a load
    of 7 to 11, 2026-12-24.

    | Nodes | `hierarchy` before | now | `radial` before | now | `force` before | now |
    | ----- | ------------------ | --- | --------------- | --- | -------------- | --- |
    | 99    | 170                | 125 | 159             | 111 | 142            | 92  |
    | 500   | 246                | 200 | 217             | 165 | 167            | 117 |
    | 2,000 | 482                | 435 | 323             | 285 | 226            | 178 |
    | 5,000 | 1,018              | 974 | 628             | 582 | 349            | 308 |

  - All lines of edges are one path, without a branch (`src/lib/path-one.ts`): straight, bent, loops, along the ranks and
    round others. Sigma writes out the place on each path about ten times in its programs of edges, twice of them in a
    search for where the line leaves its node, with all shapes of nodes in it. HLSL has no calls, so on Windows the browser
    hands Direct3D's compiler all of that. Each program alone in Chrome 159 on GitHub's Windows machine, in ms, medians
    of 3 runs:

    | Paths                                                 | Program that cuts lines at nodes | Program of edges, each of two |
    | ----------------------------------------------------- | -------------------------------- | ----------------------------- |
    | straight                                              | 249                              | 60                            |
    | straight, bent, loop, sigma's own                     | 1,525                            | 228                           |
    | those and two of ours with branches and early returns | 5,389                            | 1,372                         |
    | one for all lines, without a branch                   | 869                              | 422                           |

    The first two rows are of another run, in which the third took 4,952 and 1,406. All other programs take under 60 ms each. It is not the unrolling of loops: with a count that the compiler cannot know the
    search takes nearly as long. With one shape of nodes in place of six the one path would take 541. The lines run where
    they ran: over eight kinds of lines, four states, two widths and two zooms in three engines no pixel differs by more
    than 2 of 255, but at one spot in Firefox by 20, and of 720,000 points under the pointer 6 at the border of a line have another answer.

    First picture at 99 nodes in ms, medians. The columns are the drawing before 2026-12-24, with fewer programs that are
    begun together (above), and with one path as well. GitHub's Windows machines differ from run to run, so only what is
    beside each other in one row was measured in turns:

    | Browser                               | Layout      | before | begun together | one path as well |
    | ------------------------------------- | ----------- | ------ | -------------- | ---------------- |
    | Chrome 159, Windows, no graphics card | `hierarchy` | 7,201  | 4,824          |                  |
    |                                       | `force`     | 7,698  | 5,416          |                  |
    | the same, another run                 | `hierarchy` |        | 6,468          | 1,403            |
    |                                       | `radial`    |        | 6,384          | 1,369            |
    |                                       | `force`     |        | 6,275          | 1,260            |
    | Chromium, Apple M4 Max                | `hierarchy` | 170    | 125            | not measured     |
    |                                       | `radial`    | 159    | 111            | not measured     |
    |                                       | `force`     | 142    | 92             | not measured     |

    With one path the programs that are begun together still save 0.84 seconds there, and those of labels 0.1. While the view
    is dragged, that machine shows as many pictures a second as before or more, from 47.6 to 56.2 at 500 nodes in
    `hierarchy` and from 16 to 18 at 2,000.

  - A browser keeps only so many WebGL contexts and takes the oldest away for a new one: of 21 graphs on one page,
    Chromium and WebKit left the oldest without a drawing (measured). The component then shows a notice.
  - graphology and sigma look keys up in plain objects, so the graph's keys are numbers of ours, never ids from data.
  - Colours are parsed by sigma, not by the browser's CSS, and what it cannot read becomes black without a word. The
    package therefore reads hex and comma-separated `rgb()` only, checks every style value itself, and reports the rest.
  - Sigma grows sizes with the square root of the zoom. The package sets its own rule (`src/lib/legible.ts`): full size
    where neighbours have 2.5 diameters of room, else in step with their distance. Sigma asks for no size again when the
    view moves, so the package has the few nodes that are singled out drawn anew. The closest view is where neighbours
    are 160 pixels apart, at least a twentieth of the graph.
  - Sigma draws edges and borders at half the width it is given (measured at pixel ratios 1, 2 and 3, 4.1.2). The
    package doubles both; the browser specs read the widths from the drawing.
  - Sigma moves a dragged node in the graph it was made with, not in one given to it later (read in 4.1.2), so the
    package moves dragged nodes itself.
  - Sigma calls any second release within 300 ms a double click, also after a drag and on another node, and zooms. The
    package tells them apart itself (`src/lib/pointer.ts`).
  - Sigma lets a view that still moves go on while the pointer drags it, which undoes most of a quick second pan (read
    in 4.1.2). The package stops the view at each press.
  - Sigma draws a loop at half the radius it is told, 20 pixels for a node of 10, and none at all where the line is wide,
    since the arrow head has no room (measured, 4.1.2). The package gives each loop its size by its node and its line
    (`src/lib/edge-line.ts`).
  - Sigma writes labels character by character from an atlas: Arabic and Hebrew come out reversed, Devanagari and Thai
    with their marks detached, and labels lie over each other (measured, 4.1.2). The package writes them on a 2D canvas of
    its own after each render (`src/lib/labels.ts`), by whole strings. Where each stands and from which zoom on it shows is computed once for a layout, and again for other labels, sizes or a much larger view, so nothing flickers while the view moves (`src/lib/names`). A label keeps clear of other labels and of nodes, and of the edges of other nodes where there is free ground. For the labels beside a graph that is shown whole the box that sigma scales it to is longer at the right (`src/lib/room.ts`). For that the labels are chosen a few times each time a graph with room is shown whole; while the view gets another size, once that has stayed for 150 ms.
    Writing them takes 0.2 to 1.2 ms of a frame at 2,000 nodes and 0.2 to 2.2 ms at 5,000; choosing them, once for a
    layout, 9 to 36 ms and 17 to 70 ms (measured in three engines on a busy machine). Firefox and WebKit keep the screen's
    rate at both sizes. Chromium, which draws in software here, does not, but its frames are a third shorter than with
    sigma's labels.
  - Sigma turns the view with two fingers, and where it is told not to, it still moves the view as if it had turned: by 100
    pixels for 20 degrees near the edge (measured, 4.1.2). Labels chosen for a level graph would lie over each other in a
    turned one, so the package handles two fingers itself (`src/lib/pinch.ts`).
  - Sigma turns the view with the secondary button, for which it keeps the browser's menu away, and has a node that such a
    press is on follow the pointer (4.1.2). The package turns the first off and refuses the second. What asks for a menu, and
    a finger that stays, is told apart in `src/lib/menu-press.ts`.
  - Sigma's types stay out of the package's public types.
- **Not measured:** drawing speed of version 4 against 3.

## Data: graphology

- **Decision:** `graphology` `^0.26.0` (MIT, 12.8 KB gzip), the structure sigma and the layouts below read.
- **Risk:** one maintainer, last release 2025-01-26. It is stable and small, and has no replacement sigma accepts.

- `graphology-types` holds types only and costs a page nothing; graphology asks for it beside itself.

## Layouts

- **Hierarchy:** a module of ours (`src/lib/layout/hierarchy.ts`): longest-path ranks, every parent beyond its children,
  siblings ordered for few crossings, and a strong line from each node to one parent. A line to another parent is thin and
  has a lane of its own beside the nodes (2026-12-23). Each island of the graph is tried in several forms, upright, lying or
  folded into one column, and stands in the one that shows the most names in the view.
  - `@dagrejs/dagre` 3.1.5 (MIT, 16 KB gzip) was built in first and taken out. It adds a helper node for every rank an
    edge passes, so it stops the page at the design size, and it overflows the stack on a long chain.
  - `d3-dag` 2.0.0 (MIT, 40 KB gzip with its fast operators, one maintainer) is the library to take if one is. It too
    needs a limit and a second layout beyond it, and neither of the two leaves room for names or folds.
  - **Known weakness:** in a large hierarchy many edges share a line, so the whole view is an overview.
  - **Reopens when** an adopter needs fewer crossings at a few hundred nodes.

The hierarchy as it was before the lanes, compared in Node on 2026-12-21 on seeded random graphs, edges drawn straight,
60 s limit. "Extra" is the chance of a second parent.

| Graph                   | Ours                    | dagre                    | d3-dag                   |
| ----------------------- | ----------------------- | ------------------------ | ------------------------ |
| 2,000 nodes, 10 % extra | 10 ms, 49,045 crossings | 752 ms, 49,059 crossings | 286 ms, 48,486 crossings |
| 2,000 nodes, 30 % extra | 11 ms, 142,040          | 4,668 ms, 135,906        | 425 ms, 119,786          |
| 5,000 nodes, 30 % extra | 25 ms                   | not done in 60 s         | 1,198 ms                 |
| 300 nodes, 3,000 edges  | 6 ms                    | 4,456 ms                 | 5,295 ms                 |
| chain of 5,000          | 19 ms                   | stack overflow           | 87 ms                    |

- **Force:** `graphology-layout-forceatlas2` 0.10.1 (3.3 KB). Same maintainer and risk as graphology. What overlaps is
  parted afterwards by a pass of ours (`src/lib/layout/force.ts`).
  - `graphology-layout-noverlap` 0.4.2 did that at first and was taken out on 2026-12-23: on trees it never came to an end,
    since a node between two others went to and fro. Ours pushes a little further than it must, and is done after 8 passes
    at 500 nodes and 28 at 5,000 (measured on random graphs with 1.5 edges per node).
- **No worker:** the force layout's own worker is built from a blob URL, which the policy refuses, and a worker file
  of ours would depend on each application's bundler. The iterations run on the main thread in time slices instead.
  Radial, concentric and grid placement are a few lines each and need no library.
- `force` (with ForceAtlas2), `hierarchy` and `radial` are each loaded when a graph first needs it, by a dynamic import
  (2026-12-30); `grid`, `concentric` and the choice of `auto` come with the drawing. A page that Vite builds then fetches,
  gzip: 154 kB with `grid`, 160 with `force`, 163 with `radial` and 164 with `hierarchy`, where it was 174 for any of them.
  It takes more requests for that: 12 files instead of 4 with `radial`, since the bundler gives what several of these
  parts share a file of its own. While a layout is on its way only the arrangement waits: every update draws, by the
  layout that drew last or the one the nodes stand in, so that what a filter hides never stays drawn
  (`src/lib/turns.ts`). One that could not be loaded is asked for again for another layout, other options or
  `relayout()` only. None of the graphology packages is published with provenance.

Measured in Node on synthetic graphs with 1.5 edges per node:

| Nodes | One force iteration |
| ----- | ------------------- |
| 500   | 0.7 ms              |
| 1,000 | 1.6 ms              |
| 2,000 | 3.8 ms              |
| 5,000 | 12.3 ms             |

- **Settings:** ForceAtlas2 with its inferred settings, `adjustSizes` off and Barnes-Hut on above 500 nodes. With
  `adjustSizes` on, a tree of 200 nodes kept 8,744 edge crossings instead of 2.
- **Design size:** 2,000 nodes. Up to it a force layout runs 250 iterations and the full overlap pass, above it 120
  and a shorter one, for at most 8 ms of each frame.
- **Measured settling** (2026-12-21, a tree, Apple M4 Max), 2,000 nodes: Firefox 1.6 s, WebKit 2.3 s, Chromium 2.1 s;
  5,000 nodes: Firefox 3.5 s, WebKit 3.7 s, at about 30 frames per second. Chromium without a graphics card took 11 s
  for 2,000, nearly all of it in the software that draws.
- **Single iterations:** the libraries publish whole runs only, and calling those again and again forgets the nodes'
  speeds (1,000 nodes: 56 edge crossings in calls of 10 iterations, 293 in calls of 1). The package therefore imports
  their modules `iterate.js`, `helpers.js` and `defaults.js`, which are no documented interface. A test holds the
  stepped result equal to the documented one, and fails when an update changes them.

- **A graph that grows or shrinks** (2026-12-22): hierarchy and radial are laid out again and moved as a whole so that
  the expanded node stays; force runs 30 iterations and the overlap passes from where the nodes are. Measured on trees
  grown from 100 to 400 nodes in steps of 20, three seeds, "move" being the worst step's median over earlier nodes in
  usual edge lengths:

| Iterations           | Edge crossings at 400 nodes | Move        |
| -------------------- | --------------------------- | ----------- |
| 30                   | 10, 8, 5                    | 0.68 – 0.76 |
| 60                   | 12, 3, 10                   | 0.95 – 1.04 |
| 120                  | 5, 8, 13                    | 1.15 – 1.23 |
| laid out in one step | 37, 35, 31                  | all         |

## Left out

Sizing nodes by centrality and colouring them by community: an application can do both through its style callback, and
two dependencies fewer remain.

## Reopens when

Sigma goes a quarter without a behaviour change in a minor (widen the range), a graph above the design size is a real
use, or graphology stops working with a sigma we need.
