// The page's colour scheme: the choice is on the root element, kept for the session. `system` leaves it to the browser
export type Scheme = "system" | "light" | "dark";

const KEY = "sveltekg-demo-scheme";

// Storage a browser blocks (a privacy mode) throws: the page then shows the browser's scheme and keeps no choice
export function storedScheme(): Scheme {
  try {
    const stored = sessionStorage.getItem(KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

export function applyScheme(scheme: Scheme): void {
  const root = document.documentElement;
  try {
    sessionStorage.setItem(KEY, scheme);
  } catch {
    // Not kept: the page shows the choice until it is left or the browser's scheme changes
  }
  if (scheme === "system") delete root.dataset.scheme;
  else root.dataset.scheme = scheme;
}
