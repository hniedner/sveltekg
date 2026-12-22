// The chooser on its own. With a graph it is site/browser/chooser.spec.ts.
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { expect, test, vi } from "vitest";
import { GraphLayoutChooser, type GraphLayout } from "./index.ts";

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

// As a user's choice does: the option is selected, then the select says so
async function choose(name: string): Promise<void> {
  screen.getByRole<HTMLOptionElement>("option", { name }).selected = true;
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
