// The test site's server, on Node's own http module. At start it reads every file of the build folder into a map
// from URL path to contents; a request is answered only by a lookup in that map, so no request text ever becomes a
// file path. Every answer carries the strict policy.
// Start it after the site's build with: node site/server.ts
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, relative, sep } from "node:path";

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};

// The strict policy: no inline script or style, no blob: or data: source, a worker only from the site's own files
const POLICY = "default-src 'self'; script-src 'self'; style-src 'self'";

interface BuiltFile {
  body: Buffer;
  type: string;
}

const DIST = join(import.meta.dirname, "dist");
const files = new Map<string, BuiltFile>();
for (const entry of readdirSync(DIST, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const path = join(entry.parentPath, entry.name);
  files.set(`/${relative(DIST, path).split(sep).join("/")}`, {
    body: readFileSync(path),
    type: TYPES[extname(path)] ?? "application/octet-stream",
  });
}
const index = files.get("/index.html");
if (!index) throw new Error(`no index.html in ${DIST}: run pnpm site:build`);
files.set("/", index);

createServer((request, response) => {
  const [path = ""] = (request.url ?? "").split("?", 1);
  const file = files.get(path);
  response.setHeader("Content-Security-Policy", POLICY);
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "Content-Type": file.type }).end(file.body);
}).listen(Number(process.env.SKG_PORT) || 4183, "127.0.0.1");
