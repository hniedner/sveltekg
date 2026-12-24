// The chooser on its own. With a graph it is site/browser/chooser.spec.ts.
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import OffersHost from "../../test/OffersHost.svelte";
import { unusable } from "../../test/unusable-words.ts";
import { GraphLayoutChooser, type GraphLayout } from "./index.ts";
import { DEFAULT_LAYOUT_MESSAGES } from "./messages.ts";

const layouts: GraphLayout[] = [
  "grid",
  "auto",
  "force",
  "radial",
  "concentric",
  "hierarchy",
];

const select = (name = "Layout") =>
  screen.getByRole<HTMLSelectElement>("combobox", { name });
const options = () =>
  screen.getAllByRole("option").map((option) => option.textContent.trim());
const current = () =>
  [...select().selectedOptions].map((option) => option.textContent.trim());

// As a user's choice does: the option is selected, then the select says so. To pick the one that is selected already
// is no change, of which a browser says nothing
async function choose(name: string): Promise<void> {
  const option = screen.getByRole<HTMLOptionElement>("option", { name });
  if (option.selected) return;
  option.selected = true;
  await fireEvent.input(select());
  await fireEvent.change(select());
}

test("a labelled select offers the application's layouts by name, in its order, the current one selected", () => {
  render(GraphLayoutChooser, {
    layouts,
    layout: "radial",
    onchoose: vi.fn(),
  });
  expect(options()).toEqual([
    "Grid",
    "Automatic",
    "Force",
    "Radial",
    "Concentric",
    "Hierarchy",
  ]);
  expect(current()).toEqual(["Radial"]);
  // The label is there to see, not only as a name
  expect(screen.getByText("Layout").tagName).toBe("LABEL");
});

test("another layout from the application is the one shown, and is no choice", async () => {
  const onchoose = vi.fn();
  const props = { layouts, layout: "grid" as GraphLayout, onchoose };
  const { rerender } = render(GraphLayoutChooser, props);
  await rerender({ ...props, layout: "force" });
  expect(current()).toEqual(["Force"]);
  expect(onchoose).not.toHaveBeenCalled();
});

test("a choice goes to the application and is shown once the application takes it", async () => {
  const onchoose = vi.fn();
  const props = { layouts, layout: "grid" as GraphLayout, onchoose };
  const { rerender } = render(GraphLayoutChooser, props);
  await choose("Hierarchy");
  expect(onchoose.mock.calls).toEqual([["hierarchy"]]);
  await rerender({ ...props, layout: "hierarchy" });
  expect(current()).toEqual(["Hierarchy"]);
});

test("a choice the application does not take up leaves its layout shown", async () => {
  const onchoose = vi.fn();
  render(GraphLayoutChooser, { layouts, layout: "grid", onchoose });
  await choose("Hierarchy");
  await waitFor(() => expect(current()).toEqual(["Grid"]));
  expect(onchoose.mock.calls).toEqual([["hierarchy"]]);
});

test.each([
  ["auto", "force", "Automatic (Force)"],
  ["auto", "hierarchy", "Automatic (Hierarchy)"],
  ["auto", undefined, "Automatic"],
  ["grid", "grid", "Automatic"],
] as const)(
  "with layout %s and %s resolved, the option for auto is %s",
  (layout, resolved, name) => {
    render(GraphLayoutChooser, {
      layouts: ["auto", "grid"],
      layout,
      resolved,
      onchoose: vi.fn(),
    });
    expect(options()).toEqual([name, "Grid"]);
  },
);

test.each([
  [
    "the label",
    { label: "Anordnung" },
    "Anordnung",
    ["Automatic (Force)", "Force", "Grid"],
  ],
  [
    "one name, also where auto names it",
    { names: { force: "Kräfte" } },
    "Layout",
    ["Automatic (Kräfte)", "Kräfte", "Grid"],
  ],
  [
    "the words for auto once resolved",
    { automatic: (name: string) => `${name}, von selbst` },
    "Layout",
    ["Force, von selbst", "Force", "Grid"],
  ],
])("the application replaces %s on its own", (_, messages, label, expected) => {
  render(GraphLayoutChooser, {
    layouts: ["auto", "force", "grid"],
    layout: "auto",
    resolved: "force",
    onchoose: vi.fn(),
    messages,
  });
  expect(select(label)).toBeTruthy();
  expect(options()).toEqual(expected);
});

test.each([
  ...unusable(DEFAULT_LAYOUT_MESSAGES),
  ...unusable(DEFAULT_LAYOUT_MESSAGES.names).map(
    ([name, names]) => [`names of layouts: ${name}`, { names }] as const,
  ),
])("%s leave the chooser its own", (_, messages) => {
  const props = { layouts, layout: "auto", resolved: "force" } as const;
  expect(() =>
    render(GraphLayoutChooser, { ...props, onchoose: vi.fn(), messages }),
  ).not.toThrow();
  expect(
    screen.getByRole<HTMLSelectElement>("combobox").labels[0].firstChild
      ?.textContent,
  ).toMatch(/^\s*Layout\s*$/);
  expect(options()).toEqual([
    "Grid",
    "Automatic (Force)",
    "Force",
    "Radial",
    "Concentric",
    "Hierarchy",
  ]);
});

test("a name that can be used is taken beside those that cannot, also where auto names it", () => {
  render(GraphLayoutChooser, {
    layouts: ["auto", "force", "grid"],
    layout: "auto",
    resolved: "force",
    onchoose: vi.fn(),
    messages: { names: { auto: " ", force: "Kräfte", grid: "" } },
  });
  expect(options()).toEqual(["Automatic (Kräfte)", "Kräfte", "Grid"]);
});

// Of those that are offered
const chosen = () =>
  screen
    .queryAllByRole("option", { selected: true })
    .map((option) => option.textContent.trim());

test("without a layout none of the options is chosen, and auto names none", () => {
  render(GraphLayoutChooser, {
    layouts: ["auto", "force"],
    layout: undefined,
    resolved: "force",
    onchoose: vi.fn(),
  });
  expect(options()).toEqual(["Automatic", "Force"]);
  expect(chosen()).toEqual([]);
});

test("without a layout every choice is heard, the first option's too, and none is chosen until the application takes it up", async () => {
  const onchoose = vi.fn();
  const props = { layouts, layout: undefined, onchoose };
  const { rerender } = render(GraphLayoutChooser, props);
  await choose("Grid");
  expect(onchoose.mock.calls).toEqual([["grid"]]);
  expect(chosen()).toEqual([]);
  await choose("Grid");
  await choose("Force");
  expect(onchoose.mock.calls).toEqual([["grid"], ["grid"], ["force"]]);
  await rerender({ layout: "grid" });
  expect(chosen()).toEqual(["Grid"]);
});

test.each(["replace", "turn"] as const)(
  "after a choice that was not taken up, the current layout is still shown when the list has another order (%s)",
  async (change) => {
    const { component } = render(OffersHost, { onchoose: vi.fn() });
    const list = component as unknown as Record<typeof change, () => void>;
    await choose("Grid");
    list[change]();
    await waitFor(() => expect(options()).toEqual(["Force", "Grid"]));
    await waitFor(() => expect(current()).toEqual(["Force"]));
  },
);

// A form around it may hear of the choice first, and hand everything on again
test("a choice is heard also where the application hands in the same layouts anew on the select's own input event", async () => {
  const onchoose = vi.fn();
  const props = { layouts, layout: "force" as GraphLayout, onchoose };
  const { rerender } = render(GraphLayoutChooser, props);
  select().selectedIndex = layouts.indexOf("grid");
  await rerender({ ...props, layouts: [...layouts] });
  await fireEvent.change(select());
  expect(onchoose.mock.calls).toEqual([["grid"]]);
  expect(current()).toEqual(["Force"]);
});

test("a layout that the application takes back leaves none chosen", async () => {
  const props = { layouts, onchoose: vi.fn() };
  const { rerender } = render(GraphLayoutChooser, { ...props, layout: "grid" });
  expect(chosen()).toEqual(["Grid"]);
  await rerender({ layout: undefined });
  expect(chosen()).toEqual([]);
});

test("every class of the chooser is the package's", () => {
  const { container } = render(GraphLayoutChooser, {
    layouts,
    layout: "auto",
    onchoose: vi.fn(),
  });
  const classes = [...container.querySelectorAll("[class]")].flatMap(
    (element) => [...element.classList],
  );
  expect(classes).not.toEqual([]);
  // Svelte's own scoping classes would come from a <style> block, which the lint refuses
  expect(classes.filter((name) => !/^skg(-|$)/.test(name))).toEqual([]);
});

test("when a form around it is reset, the application's layout is still the one shown", () => {
  const form = document.body.appendChild(document.createElement("form"));
  render(GraphLayoutChooser, {
    target: form,
    props: { layouts, layout: "radial", onchoose: vi.fn() },
  });
  form.reset();
  expect(current()).toEqual(["Radial"]);
});

test("when a form around it is reset, a chooser without a layout has still none chosen", async () => {
  const form = document.body.appendChild(document.createElement("form"));
  const onchoose = vi.fn();
  render(GraphLayoutChooser, {
    target: form,
    props: { layouts, layout: undefined, onchoose },
  });
  form.reset();
  expect(chosen()).toEqual([]);
  await choose("Grid");
  expect(onchoose.mock.calls).toEqual([["grid"]]);
});

test("an application's own name for auto stays when it is known which layout that is", () => {
  render(GraphLayoutChooser, {
    layouts: ["auto", "force"],
    layout: "auto",
    resolved: "force",
    onchoose: vi.fn(),
    messages: { names: { auto: "Von selbst", force: "Kraft" } },
  });
  expect(options()).toEqual(["Von selbst (Kraft)", "Kraft"]);
});

test("a layout that is offered twice is there twice, and can be chosen", async () => {
  const onchoose = vi.fn();
  render(GraphLayoutChooser, {
    layouts: ["grid", "force", "grid"],
    layout: "grid",
    onchoose,
  });
  expect(options()).toEqual(["Grid", "Force", "Grid"]);
  await choose("Force");
  expect(onchoose.mock.calls).toEqual([["force"]]);
});
