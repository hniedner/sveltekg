// The search in a page that a server has rendered, whose field may have a text before the script is there.
import { screen } from "@testing-library/svelte";
import { flushSync, hydrate, tick, unmount } from "svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch } from "./index.ts";

// What `render` of svelte/server makes of the search, whose modules cannot be had beside the browser's
const MARKUP = `<!--[--><!--$s1--><div class="skg-search"><label for="s1">Find a node</label> <div class="skg-search-field"><input id="s1" class="skg-input" type="text" role="combobox" autocomplete="off" spellcheck="false" aria-autocomplete="list" aria-expanded="false" value=""/> <div class="skg-found"><div class="skg-said" role="status"></div> <!--[-1--><!--]--></div></div></div><!--]-->`;

test("a text that is in the field before the script is stays there, and opens no list by itself", async () => {
  const page = new DOMParser().parseFromString(
    `<main>${MARKUP}</main>`,
    "text/html",
  );
  const target = document.body.appendChild(page.querySelector("main")!);
  const field = screen.getByRole<HTMLInputElement>("combobox");
  field.value = "aor";
  const nodes = [{ id: "a", label: "Aorta" }];
  const search = hydrate(GraphSearch, {
    target,
    props: { nodes, onchoose: vi.fn() },
  });
  flushSync();
  await tick();
  // The same field, taken over and not made anew
  expect(screen.getByRole("combobox")).toBe(field);
  expect(field.value).toBe("aor");
  expect(screen.queryAllByRole("option")).toEqual([]);
  await unmount(search);
  target.remove();
});
