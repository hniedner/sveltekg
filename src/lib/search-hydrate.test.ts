// The search in a page that a server has rendered, whose field may have a text before the script is there.
import { fireEvent, screen } from "@testing-library/svelte";
import { flushSync, hydrate, tick, unmount } from "svelte";
import { expect, test, vi } from "vitest";
import { GraphSearch } from "./index.ts";

// What `render` of svelte/server makes of the search, whose modules cannot be had beside the browser's
const markup = (more = "", switches = "<!--[-1-->") =>
  `<!--[--><!--$s1--><div class="skg-search"><label for="s1">Find a node</label> <div class="skg-search-field"><input id="s1" class="skg-input" type="text" role="combobox" autocomplete="off" spellcheck="false"${more} aria-autocomplete="list" aria-expanded="false" value=""/> ${switches}<!--]--> <div class="skg-found" role="presentation"><div class="skg-said" role="status"></div> <!--[-1--><!--]--></div></div></div><!--]-->`;
const SWITCHES = `<!--[0--><div class="skg-switches" role="presentation"><label class="skg-switch"><input type="checkbox"/> Exact</label><!----> <label class="skg-switch"><input type="checkbox"/> Case sensitive</label><!----></div>`;

const nodes = [
  { id: "a", label: "Aorta" },
  { id: "v", label: "Aortic valve" },
];

// The page as the server sent it, and the script that comes later
function served(html: string, props: { switches?: boolean } = {}) {
  const page = new DOMParser().parseFromString(
    `<main>${html}</main>`,
    "text/html",
  );
  const target = document.body.appendChild(page.querySelector("main")!);
  const start = async () => {
    const search = hydrate(GraphSearch, {
      target,
      props: { nodes, onchoose: vi.fn(), ...props },
    });
    flushSync();
    await tick();
    return async () => {
      await unmount(search);
      target.remove();
    };
  };
  return { field: screen.getByRole<HTMLInputElement>("combobox"), start };
}

test("a text that is in the field before the script is stays there, and opens no list by itself", async () => {
  const { field, start } = served(markup());
  field.value = "aor";
  const end = await start();
  // The same field, taken over and not made anew
  expect(screen.getByRole("combobox")).toBe(field);
  expect(field.value).toBe("aor");
  expect(screen.queryAllByRole("option")).toEqual([]);
  await end();
});

test("a switch that is turned on before the script is there holds for what is typed then", async () => {
  const { field, start } = served(markup(' autocapitalize="none"', SWITCHES), {
    switches: true,
  });
  const exact = screen.getByRole<HTMLInputElement>("checkbox", {
    name: "Exact",
  });
  exact.checked = true;
  const end = await start();
  expect(screen.getByRole("checkbox", { name: "Exact" })).toBe(exact);
  expect(exact.checked).toBe(true);
  await fireEvent.input(field, { target: { value: "aort" } });
  expect(screen.queryAllByRole("option")).toEqual([]);
  await fireEvent.input(field, { target: { value: "aorta" } });
  expect(screen.queryAllByRole("option")).toHaveLength(1);
  await end();
});
