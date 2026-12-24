// The test site's page as a server renders it, which the site itself is not: the markup that Svelte's server build makes
// of site/src/Served.svelte, put into the page that the site's own server sends, under its policy.
import type { Page } from "@playwright/test";
import { join } from "node:path";
import { createServer, type InlineConfig } from "vite";

const SITE = join(import.meta.dirname, "..");
const CONFIG: InlineConfig = {
  configFile: join(SITE, "vite.config.ts"),
  root: SITE,
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
};

/** Renders the page `case` on a server */
export async function rendered(name: string): Promise<string> {
  const vite = await createServer(CONFIG);
  try {
    const { render } = (await vite.ssrLoadModule(
      "svelte/server",
    )) as typeof import("svelte/server");
    const { default: Served } = (await vite.ssrLoadModule(
      join(SITE, "src/Served.svelte"),
    )) as typeof import("../src/Served.svelte");
    return render(Served, { props: { page: name } }).body;
  } finally {
    await vite.close();
  }
}

/** Has the page answer with that markup in it */
export const serve = (page: Page, markup: string) =>
  page.route(/[?]case=served/, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(
      /<body>/,
      (tag) => `${tag}<main id="served">${markup}</main>`,
    );
    await route.fulfill({ response, body });
  });
