// The relief of the castle's stone, slates and boards (surface-material.ts). The shader itself only runs on a graphics card (it was looked at in the running
// game), so this checks what can be checked without one: that relief is opt-in, is switched on in the shader's own text only when asked for (and only where there is
// a pattern to take a height from), carries its strength to the shader, and cannot share a compiled program with the same surface left flat.
import { Texture, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import { createSurfaceMaterial, type SurfaceTextures } from "./surface-material";

const textures = (): SurfaceTextures => ({ brick: new Texture(), stone: new Texture(), plaster: new Texture(), wood: new Texture(), roof: new Texture(), dispose() {} });

/** What three hands to onBeforeCompile, cut down to the includes the surface material patches. */
function compile(material: MeshStandardMaterial) {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: "#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>\nvoid main() {}",
    fragmentShader: "#include <common>\nvoid main() {\n#include <color_fragment>\n#include <normal_fragment_maps>\n  gl_FragColor = vec4(1.0);\n}",
  };
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, {} as WebGLRenderer);
  return shader;
}

describe("the relief of a surface", () => {
  it("is off unless asked for: the street's surfaces stay as flat as they were", () => {
    const flat = compile(createSurfaceMaterial({ profile: "stone", textures: textures() }));
    expect(flat.fragmentShader).not.toContain("#define SURF_RELIEF");
    expect(flat.uniforms.uSurfRelief).toBeUndefined();
    // the pattern itself is still there
    expect(flat.fragmentShader).toContain("#define SURF_HAS_A");
    expect(flat.uniforms.uSurfA).toBeDefined();
    const zero = compile(createSurfaceMaterial({ profile: "stone", textures: textures(), relief: 0 }));
    expect(zero.fragmentShader).not.toContain("#define SURF_RELIEF");
  });

  it("is switched on in the shader's text, ahead of everything that uses it, and carries its strength", () => {
    const shader = compile(createSurfaceMaterial({ profile: "stone", textures: textures(), vertexColors: true, relief: 1.6 }));
    expect(shader.fragmentShader).toContain("#define SURF_RELIEF");
    expect(shader.fragmentShader.indexOf("#define SURF_RELIEF")).toBeLessThan(shader.fragmentShader.indexOf("#include <common>"));
    expect(shader.uniforms.uSurfRelief.value).toBe(1.6);
    // the tilt of the normal is worked out after three.js has its own normal, and comes from the pattern's slope
    const normalAt = shader.fragmentShader.indexOf("#include <normal_fragment_maps>");
    expect(normalAt).toBeGreaterThan(-1);
    expect(shader.fragmentShader.indexOf("dFdx(surfHeight)")).toBeGreaterThan(normalAt);
    expect(shader.fragmentShader).toContain("uSurfRelief");
  });

  it("is ignored where there is no pattern to take a height from", () => {
    const shader = compile(createSurfaceMaterial({ profile: "none", textures: textures(), vertexColors: true, relief: 1.3 }));
    expect(shader.fragmentShader).not.toContain("#define SURF_RELIEF");
    expect(shader.uniforms.uSurfRelief).toBeUndefined();
  });

  it("gives a surface with relief its own compiled program, never the flat one's", () => {
    const keyOf = (relief: number, profile: "stone" | "none" = "stone") => createSurfaceMaterial({ profile, textures: textures(), vertexColors: true, relief }).customProgramCacheKey();
    expect(keyOf(1.6)).not.toBe(keyOf(0));
    expect(keyOf(1.6).endsWith("r")).toBe(true);
    expect(keyOf(0).endsWith("r")).toBe(false);
    // two strengths share the one program (the strength is a uniform, not a recompile)
    expect(keyOf(1.1)).toBe(keyOf(1.6));
    // a surface that cannot have relief has the key it always had
    expect(keyOf(1.3, "none")).toBe(keyOf(0, "none"));
  });
});
