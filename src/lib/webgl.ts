// Whether the browser gives such a context. It keeps only a few alive, so this one is given back
function gives(attributes?: WebGLContextAttributes): boolean {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", attributes);
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return gl !== null;
}

/** How the browser gives WebGL2, which the drawing library needs: not at all, only in software, or as it should */
export function webGL2(): "none" | "slow" | "fast" {
  if (typeof WebGL2RenderingContext === "undefined") return "none";
  if (gives({ failIfMajorPerformanceCaveat: true })) return "fast";
  return gives() ? "slow" : "none";
}
