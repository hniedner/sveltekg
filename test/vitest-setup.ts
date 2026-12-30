import { cleanup } from "@testing-library/svelte";
import { afterEach, expect } from "vitest";
import { fetched } from "../src/lib/layout/loaded.ts";

// jsdom lays nothing out and has no such methods; the server render's tests have no elements at all
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = () => undefined;
  // It does have the browser's rule that hides a popover until it is shown
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      this.style.display = "block";
    },
    hidePopover(this: HTMLElement) {
      this.style.display = "";
    },
  });
}

afterEach(() => cleanup());

// The layouts are there as on a page that has drawn each of them, but for the tests of their loading. Before the file is
// read, since some lay out graphs as they are
if (!expect.getState().testPath!.endsWith("-fetched.test.ts"))
  await Promise.all((["force", "hierarchy", "radial"] as const).map(fetched));
