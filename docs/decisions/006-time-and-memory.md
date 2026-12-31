# 006: Where time and memory go

Measured 2026-12-31, on the code that is to become 0.5.0.

- **Need:** know what a drawing spends its time and memory on, repair only what a user notices and what saves a fifth or
  more, and write down why the rest stays.
- **Decision:** one repair. While the view moved or zoomed, the look of every node and line was worked out again although
  none had changed; now it is not (`src/lib/begin-sigma.ts`). Nothing else was worth a change.
- **Guard:** `site/browser/moved-view.spec.ts` counts the frames in which data of nodes or lines go to the graphics card:
  none while the view moves, at most one in a turn of the wheel. It measures no time, so a busy machine cannot fail it.
- **Reopens when:** a graph of a size below is noticeably slower than here, or a new version of sigma is taken.

## How it was measured

An Apple M4 Max with 16 cores and 128 GB, macOS 27.3, in Playwright's Chromium with the graphics card. "Phone" is a
phone's screen on the same Mac with the processor slowed six times: no real phone, and its graphics card is not slowed.
Each figure is the median of seven new pages, with the least and the most in brackets. The machine was otherwise quiet
(load 2 to 4), except for the turns of the wheel (load 4 to 7).

Three uses, all in the layout `hierarchy`: 28 nodes drawn as boxes with text, and 500 and 5,000 nodes as dots with names,
taken from a real terminology. The graph of 5,000 nodes has 8,844 lines.

## Times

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

The turns of the wheel are medians of five pages, three where the machine was slowed. Zooming in every frame around one
place is the best case for the repair. With turns of the wheel the desktop had 4 % late pictures before and 3 to 4 %
after. Slowed six times, between a quarter and a half still come late, before as after: there the repair saves work, but
the zoom does not look smoother.

## Memory

What the page holds more than before the graph, after a clean-up by the browser. Desktop and phone differ by less than
1 MB, except in the third column.

| Use         | Drawn   | After 12 changes     | After the graph is removed |
| ----------- | ------- | -------------------- | -------------------------- |
| 28 boxes    | 3.5 MB  | 5.3 MB               | 4.1 MB                     |
| 500 nodes   | 9.5 MB  | 11.9 MB              | 5.3 MB                     |
| 5,000 nodes | 60.9 MB | 66.7 MB (phone 86.4) | 8.0 MB                     |

With 60 changes in place of 12, tried with 28 boxes and 500 nodes, it levelled off, so nothing
piles up.

## Where the time goes

Calls were counted exactly. Shares come from a profile of the desktop, taken on the same day while the Mac was busier (load
4 to 15), and are parts of the time in which the browser was busy. The shares are from before the repair, except where it says so.

| Use                           | Function                                                | Share             | Calls                                         | Verdict                                                                                                             |
| ----------------------------- | ------------------------------------------------------- | ----------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Zoom, 5,000                   | sigma's `refreshState`: the look of all nodes and lines | 60 %              | 420,000 nodes and 742,896 lines in 120 frames | **Outlier.** Not needed, as nothing had changed. Since the repair: none                                             |
| Move, 5,000                   | the same                                                | once per movement | 5,000 nodes and 8,844 lines                   | Not needed. Since the repair: none                                                                                  |
| Zoom, 5,000, after the repair | finding room for the names that come closer             | about 70 %        | in parts of at most 12 ms                     | Justified: this is what a zoom is for, and the parts let pictures through                                           |
| First picture, 5,000          | choosing the names that have room (`#chosen`)           | 40 %              | 2                                             | Justified: once for the whole graph, to know how much room it needs, and once for the view it then gets             |
| First picture, 5,000          | does a name touch a line (`begins`, `ends`, `isApart`)  | below 1 % each    | 7.6, 7.6 and 2.9 million                      | Justified: the most calls of all, each a comparison of numbers                                                      |
| First picture, 5,000          | the layout `hierarchy`                                  | 17 %              | 1                                             | Justified                                                                                                           |
| First picture, 5,000          | the browser measures how wide the names are             | 6.5 %             | 34,290                                        | Justified: 2,969 long names are cut to fit, which takes about ten measurements each. Widths and cuts are remembered |
| First picture, 28 boxes       | making the WebGL context and programs                   | about 30 %        | 1                                             | Justified: any drawing with WebGL pays it                                                                           |
| Zoom, 28 boxes                | the browser's own drawing                               | 76 %              | –                                             | Not ours: the script takes 0.6 ms a frame                                                                           |
| Change, 500                   | choosing the names (`isApart` 476,628 times)            | 27 %              | 1                                             | Justified: other nodes leave other room                                                                             |
