/** Whether the browser can give a WebGL2 context, which the drawing library needs. */
export function hasWebGL2(): boolean {
  if (typeof WebGL2RenderingContext === "undefined") return false;
  const gl = document.createElement("canvas").getContext("webgl2");
  // A browser keeps only a few contexts alive: give this one back
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}
