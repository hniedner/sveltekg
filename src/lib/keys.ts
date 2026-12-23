import type { Direction } from "./layout/direction.ts";

/** What a key asks of the drawing */
export type Meant =
  | { readonly act: "go"; readonly to: Direction }
  | { readonly act: "pan"; readonly x: number; readonly y: number }
  | { readonly act: "click"; readonly additive: boolean }
  | { readonly act: "enter" }
  | { readonly act: "menu" }
  | { readonly act: "zoom"; readonly steps: number }
  | { readonly act: "whole" };

type Key = Pick<
  KeyboardEvent,
  "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey"
>;

// Of the view's width or height
const PAN = 0.25;
const go = (to: Direction): Meant => ({ act: "go", to });
const pan = (x: number, y: number): Meant => ({ act: "pan", x, y });
const zoom = (steps: number): Meant => ({ act: "zoom", steps });

// Characters, which some keyboards write with Shift and others without
const WRITTEN: [string, Meant][] = [
  ["+", zoom(1)],
  ["=", zoom(1)],
  ["-", zoom(-1)],
  ["0", { act: "whole" }],
];
const ADDING = new Map<string, Meant>([
  [" ", { act: "click", additive: true }],
]);
// By what is held
const KEYS = new Map<string, ReadonlyMap<string, Meant>>([
  [
    "",
    new Map<string, Meant>([
      ["ArrowUp", go("up")],
      ["ArrowDown", go("down")],
      ["ArrowLeft", go("left")],
      ["ArrowRight", go("right")],
      [" ", { act: "click", additive: false }],
      ["Enter", { act: "enter" }],
      ["ContextMenu", { act: "menu" }],
      ...WRITTEN,
    ]),
  ],
  [
    "Shift",
    new Map<string, Meant>([
      ["ArrowUp", pan(0, PAN)],
      ["ArrowDown", pan(0, -PAN)],
      ["ArrowLeft", pan(-PAN, 0)],
      ["ArrowRight", pan(PAN, 0)],
      ["F10", { act: "menu" }],
      ...ADDING,
      ...WRITTEN,
    ]),
  ],
  ["Command", ADDING],
  ["Shift Command", ADDING],
]);

const held = ({ shiftKey, ctrlKey, metaKey, altKey }: Key): string =>
  [shiftKey && "Shift", (ctrlKey || metaKey) && "Command", altKey && "Alt"]
    .filter(Boolean)
    .join(" ");

/** Undefined for a key that is not the drawing's, but the page's or the browser's */
export const meant = (event: Key): Meant | undefined =>
  KEYS.get(held(event))?.get(event.key);
