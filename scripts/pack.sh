#!/bin/sh
# Builds and packs the package into <dir>, and checks the tarball as it ships: publint, its file list against the
# committed package-files.txt, the manifest's repository and private fields (npm's provenance needs them) and its
# dependencies' specifiers (no local or workspace link), and the README's links (all with https://: no doc is packed).
#   sh scripts/pack.sh <dir>     the tarball stays in <dir>
set -eu
dir=$1
mkdir -p "$dir"
pnpm exec svelte-package -i src/lib -o dist
pnpm pack --pack-destination "$dir" > /dev/null
tgz=$(ls "$dir"/*.tgz)
pnpm exec publint run --strict "$tgz"
# A file that joins or leaves the tarball shows in the pull request's diff
tar -tzf "$tgz" | LC_ALL=C sort > package-files.txt
git diff --exit-code package-files.txt ||
  { echo "package-files.txt differs from the tarball: run sh scripts/pack.sh <dir> and commit package-files.txt."; exit 1; }
rm -rf "$dir/unpacked"
mkdir "$dir/unpacked"
tar -xzf "$tgz" -C "$dir/unpacked"
node --input-type=module -e '
import { readFileSync } from "node:fs";
const [dir] = process.argv.slice(1);
const m = JSON.parse(readFileSync(`${dir}/package.json`, "utf8"));
if (m.repository?.url !== "git+https://github.com/hniedner/sveltekg.git" || "private" in m)
  throw new Error("the packed manifest lacks the repository URL or sets private");
const local = Object.values(m.dependencies ?? {}).filter((v) => /^(file|link|workspace|portal):|^(\.|~?\/)/.test(v));
if (local.length) throw new Error(`the packed manifest depends on a local or workspace link: ${local.join(", ")}`);
const readme = readFileSync(`${dir}/README.md`, "utf8");
const dead = [...readme.matchAll(/\]\((?!https:\/\/)([^)]*)\)/g)].map(([, to]) => to);
if (dead.length) throw new Error(`the README links to what is not in the package: ${dead.join(", ")}`);
' "$(cd "$dir/unpacked/package" && pwd)"
