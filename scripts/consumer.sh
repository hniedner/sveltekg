#!/bin/sh
# Installs the packed package into a copy of consumer/, a SvelteKit application on the oldest Svelte of the peer range,
# builds the copy and checks its types, as an adopter does. playwright.consumer.config.ts then opens it.
#   sh scripts/consumer.sh <tarball> <dir>     <dir> is made anew
set -eu
tgz=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
dir=$2
name=@coding_doc/sveltekg
# Only the copy names the package: a committed version of it would be installed from the registry
if grep -F -l "$name" consumer/package.json consumer/pnpm-lock.yaml; then
  echo "A committed file above names $name."
  exit 1
fi
rm -rf "$dir"
mkdir -p "$dir"
git ls-files -z consumer > "$dir/.files"
tar -cf "$dir/.tar" --null -T "$dir/.files"
tar -xf "$dir/.tar" -C "$dir" --strip-components 1
rm "$dir/.files" "$dir/.tar"
cd "$dir"
pnpm install --frozen-lockfile --prefer-offline
pnpm add -D --prefer-offline -w "$tgz"
node -e '
const read = (path) => JSON.parse(require("fs").readFileSync(path, "utf8"));
const peer = read("node_modules/@coding_doc/sveltekg/package.json").peerDependencies.svelte;
const got = read("node_modules/svelte/package.json").version;
if (peer !== `^${got}`) throw new Error(`svelte ${got} is not the oldest of the peer range ${peer}`);
'
node_modules/.bin/vite build
# The types with both ways a TypeScript project resolves modules
for way in "ESNext Bundler" "NodeNext NodeNext"; do
  printf '{"extends":"./tsconfig.json","compilerOptions":{"module":"%s","moduleResolution":"%s"}}\n' \
    "${way% *}" "${way#* }" > tsconfig.way.json
  node_modules/.bin/svelte-check --tsconfig ./tsconfig.way.json --fail-on-warnings
done
