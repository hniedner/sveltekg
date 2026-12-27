// The ways in which a page changes between light and dark.
import type { Page } from "@playwright/test";

type Switch = (page: Page, to: "light" | "dark") => Promise<unknown>;
// The page's scheme under rules of the page about transitions, by which the package hears of other colours. As long as the
// change lasts, or for good
const under =
  (rules: string, isKept: boolean): Switch =>
  (page, to) =>
    page.evaluate(
      ({ to, rules, isKept }) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(rules);
        document.adoptedStyleSheets = [sheet];
        const { documentElement: root } = document;
        // The rules hold before the change, and the change is seen under them
        void getComputedStyle(root).color;
        root.style.setProperty("color-scheme", to);
        void getComputedStyle(root).color;
        if (!isKept) document.adoptedStyleSheets = [];
      },
      { to, rules, isKept },
    );

/** Each with its name in a sentence */
export const SWITCHES: readonly (readonly [string, Switch])[] = [
  [
    "the page's color-scheme",
    (page, to) =>
      page.evaluate(
        (to) => document.documentElement.style.setProperty("color-scheme", to),
        to,
      ),
  ],
  ["the system's scheme", (page, to) => page.emulateMedia({ colorScheme: to })],
  [
    "the page's color-scheme, by a switch that stops all transitions meanwhile,",
    under("* { transition: none !important }", false),
  ],
  [
    "the page's color-scheme, where the page cuts all transitions short,",
    under("* { transition-duration: 0.01ms !important }", true),
  ],
  [
    "the page's color-scheme, where the page has all colours take their time,",
    under(
      "* { transition: color 300ms, background-color 300ms !important }",
      true,
    ),
  ],
];
