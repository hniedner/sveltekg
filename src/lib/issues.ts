import { DEV } from "esm-env";
import type { DataIssue } from "./types.ts";

// What an issue is about, and in words what is wrong with it: together they tell one issue from another
function parts(issue: DataIssue): [about: object, fault: string] {
  switch (issue.kind) {
    case "duplicate-node":
      return [issue.node, `the node id "${issue.node.id}" is taken`];
    case "dangling-edge":
      return [
        issue.edge,
        `the edge from "${issue.edge.source}" to "${issue.edge.target}" lacks a node`,
      ];
    case "unreadable-color":
      return [issue.of, `the colour "${issue.value}" cannot be read`];
  }
}

/** The issues of `now` that are not in `before`, each once */
export function unheard(
  before: readonly DataIssue[],
  now: readonly DataIssue[],
): DataIssue[] {
  const heard = new Map<object, Set<string>>();
  const isNew = (issue: DataIssue) => {
    const [about, fault] = parts(issue);
    const faults = heard.get(about) ?? new Set();
    heard.set(about, faults);
    return faults.size < faults.add(fault).size;
  };
  before.forEach(isNew);
  return now.filter(isNew);
}

/** What happens to an issue when the application does not listen */
export function warn(issue: DataIssue): void {
  if (DEV) console.warn(`SvelteKG: ${parts(issue)[1]}.`, issue);
}
