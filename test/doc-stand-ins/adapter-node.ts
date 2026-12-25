// A STAND-IN for @sveltejs/adapter-node, which this package does not depend on: the call the guide's configuration makes
export default function adapter(): { name: string } {
  return { name: "@sveltejs/adapter-node" };
}
