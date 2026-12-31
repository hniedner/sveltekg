# 006: Where time and memory go

Measured 2026-12-31, on the code that is to become 0.5.0.

- **Need:** know what a drawing spends its time and memory on, repair only what a user notices and what saves a fifth or
  more, and write down why the rest stays.
- **Decision:** one repair. While the view moved or zoomed, the look of every node and line was worked out again although
  none had changed; now it is not (`src/lib/begin-sigma.ts`). Nothing else was worth a change.
- **Guard:** `site/browser/moved-view.spec.ts` counts the frames in which data of nodes or lines go to the graphics card:
  none while the view moves, at most one in a turn of the wheel that follows another. It measures no time, so a busy
  machine cannot fail it.
- **Reopens when:** a graph of a size below is noticeably slower than here, or a new version of sigma is taken.

## How it was measured

An Apple M4 Max with 16 cores and 128 GB, macOS 27.3, in Playwright's Chromium with the graphics card. "Phone" is a
phone's screen on the same Mac with the processor slowed six times: no real phone, and its graphics card is not slowed.
Each figure is the median of seven new pages, with the least and the most in brackets. The machine was otherwise quiet
(load 2 to 4), except for the turns of the wheel (load 4 to 7).

Three uses: 28 made-up nodes drawn as boxes with text, which the page itself places, and 500 and 5,000 nodes of a real
terminology as dots with names, in the layout `hierarchy`. The graph of 5,000 nodes has 8,844 lines.

## Times

With the repair:

| Use                                | Desktop          | Phone            |
| ---------------------------------- | ---------------- | ---------------- |
| First picture, 28 boxes            | 63 ms (62–69)    | 284 ms (278–287) |
| First picture, 500 nodes           | 158 ms (156–160) | 866 ms (850–883) |
| First picture, 5,000 nodes         | 664 ms (658–678) | 3.8 s (3.7–3.9)  |
| Every tenth node taken away, 500   | 568 ms (566–569) | 683 ms (675–687) |
| Every tenth node taken away, 5,000 | 760 ms (755–773) | 1.8 s (1.8–1.8)  |

A change glides to its new places for half a second, which is part of these times. In the layout `force` 5,000 nodes have
settled after 6.7 s (6.7–6.8, three pages, desktop).

Moving the view keeps to 60 pictures a second in all three uses, on both. Zooming in every frame does so on
the desktop; on the phone at least one picture in twenty takes twice as long.

What the repair saves, at 5,000 nodes. Script is the time that JavaScript runs:

| What the user does                                  | Machine          | Before           | After            |
| --------------------------------------------------- | ---------------- | ---------------- | ---------------- |
| Quick turns of the wheel, script per turn           | desktop          | 48 ms (44–49)    | 36 ms (32–37)    |
| Slow turns, script per turn                         | desktop          | 137 ms (135–140) | 118 ms (114–123) |
| Quick turns, script per turn                        | slowed six times | 214 ms (212–214) | 134 ms (133–171) |
| Slow turns, script per turn                         | slowed six times | 421 ms (417–421) | 414 ms (402–416) |
| Zooming in and out in every frame, time per picture | phone            | 100 ms (100–100) | 17 ms (17–17)    |
| Moving, time per picture                            | phone            | 33 ms (17–33)    | 17 ms (17–17)    |

The turns of the wheel, six in and six out, are medians of five pages, three where the machine was slowed. Quick ones come
0.1 seconds apart, slow ones 0.5. Zooming in every frame around one place is the best case for the repair.

A picture counts as late when it comes more than 25 ms after the last one. With turns of the wheel, and the 0.7 seconds after
them, the desktop had 4 % late pictures before and 3 to 4 % after. Slowed six times it was 50 % before and 56 % after with
quick turns, 27 % and 25 % with slow ones: there the repair saves work in quick turns, hardly any in slow ones, and the zoom
does not look smoother.

## Memory

What the page's JavaScript holds more than before the graph, after a clean-up by the browser and with the repair. Memory of
the graphics card is not in it. The last two columns are medians of three pages. Desktop and phone differ by less than
1 MB, except in the third column.

| Use         | Drawn   | After 12 changes     | After the graph is removed |
| ----------- | ------- | -------------------- | -------------------------- |
| 28 boxes    | 3.5 MB  | 5.3 MB               | 4.1 MB                     |
| 500 nodes   | 9.5 MB  | 11.9 MB              | 5.3 MB                     |
| 5,000 nodes | 60.9 MB | 66.7 MB (phone 86.4) | 8.0 MB                     |

In one run each of 300 changes on the desktop, 150 boxes went from 4.1 to 6.6 MB in the first 150 changes and to 6.8 MB in
the rest. 500 nodes went from 9.2 to 11.9 MB in the first 150 and stood at 13.4 MB in the end, after a single step of 1.5 MB.
The growth slows down: over the last 150 changes the boxes gained about 1 kB a change. 5,000 nodes were not tried for that
long. There the desktop held about 1 MB less with the code before the repair, after 12 changes as after the removal; why was
not looked into.

## Where the time goes

Calls were counted exactly, in one run each. Shares are medians of several profiles of the desktop, taken on the same day while
the Mac was busier, and are parts of the time in which the browser was busy. The shares are from before the repair, except where it says so.

| Use                           | Function                                                | Share                             | Calls                                         | Verdict                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------- | --------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Zoom, 5,000                   | sigma's `refreshState`: the look of all nodes and lines | 60 %                              | 420,000 nodes and 742,896 lines in 120 frames | **Outlier.** Not needed, as nothing had changed. Since the repair only at a few steps of a zoom, so that lines keep a width that can be seen  |
| Move, 5,000                   | the same                                                | once per movement, on the desktop | 5,000 nodes and 8,844 lines                   | Not needed. Since the repair: none                                                                                                            |
| Zoom, 5,000, after the repair | finding room for the names that come closer             | about 40 %                        | in parts of about 12 ms                       | Justified: this is what a zoom is for, and the parts let pictures through                                                                     |
| First picture, 5,000          | choosing the names that have room (`#chosen`)           | 40 %                              | 2                                             | Justified: once for the whole graph, to know how much room it needs, and once for the view it then gets                                       |
| First picture, 5,000          | does a name touch a line (`begins`, `ends`, `isApart`)  | below 1 % each                    | 7.6, 7.6 and 2.9 million                      | Justified: the most calls of all, each a comparison of numbers                                                                                |
| First picture, 5,000          | the layout `hierarchy`                                  | 17 %                              | 1                                             | Justified                                                                                                                                     |
| First picture, 5,000          | the browser measures how wide the names are             | 6.5 %                             | 34,290                                        | Justified: 2,969 long names are cut to fit, which takes about six measurements each; the rest are whole texts. Widths and cuts are remembered |
| First picture, 28 boxes       | making the WebGL context and programs                   | about 30 %                        | 1                                             | Justified: any drawing with WebGL pays it                                                                                                     |
| Zoom, 28 boxes                | the browser's own drawing                               | 76 %                              | –                                             | Not ours: the script takes 0.6 ms a frame                                                                                                     |
| Change, 500                   | choosing the names (`isApart` 476,628 times)            | 27 %                              | 2                                             | Justified: other nodes leave other room, for the whole graph and for the view                                                                 |
