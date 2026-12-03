// The cut-away that keeps the cat from being lost behind a tree. The shader itself only runs on a graphics card (it was looked at in the running
// game), so this checks what can be checked without one: that it is wired into the material's shader the way it says, keeps what the material
// already did, follows the live focus, and cannot share a compiled program with the same material left whole.
import { MeshStandardMaterial, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { describe, expect, it } from "vitest";
import type { Vec3 } from "../world/stage-constants";
import { seeThroughCat } from "./see-through";

const OPTIONS = { near: 0.9, far: 2.4, amount: 0.92, key: "test-see-through" } as const;

/** What three hands to onBeforeCompile, cut down to the parts the cut-away touches. */
function shaderOf() {
  return { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "#include <common>\nvoid main() {}", fragmentShader: "#include <common>\nvoid main() {\n#include <clipping_planes_fragment>\n  gl_FragColor = vec4(1.0);\n}" };
}
const compile = (material: MeshStandardMaterial) => {
  const shader = shaderOf();
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, {} as WebGLRenderer);
  return shader;
};

describe("seeThroughCat", () => {
  it("cuts the covering surface away round the cat in the fragment shader, and only there", () => {
    const material = new MeshStandardMaterial();
    seeThroughCat(material, [0, 0, 0], OPTIONS);
    const { fragmentShader, vertexShader } = compile(material);
    expect(fragmentShader).toContain("uniform vec3 uFocus;");
    expect(fragmentShader).toContain("smoothstep(0.90, 2.40,");
    expect(fragmentShader).toContain("cover * 0.92");
    expect(fragmentShader).toContain("discard");
    // Only things nearer the camera than the cat are cut (view space looks down -z, so nearer is a larger z).
    expect(fragmentShader).toContain("fragView.z > catView.z");
    // The rest of the shader is left alone, and the cut-away comes before the colour is worked out.
    expect(fragmentShader).toContain("gl_FragColor = vec4(1.0);");
    expect(fragmentShader.indexOf("discard")).toBeLessThan(fragmentShader.indexOf("gl_FragColor"));
    expect(vertexShader).toBe("#include <common>\nvoid main() {}");
  });

  it("follows the live focus: the shader is given the very array the game moves, not a copy", () => {
    const focus: Vec3 = [1, 2, 3];
    const material = new MeshStandardMaterial();
    seeThroughCat(material, focus, OPTIONS);
    const { uniforms } = compile(material);
    expect(uniforms.uFocus.value).toBe(focus);
    focus[0] = 9;
    expect((uniforms.uFocus.value as Vec3)[0]).toBe(9);
  });

  it("keeps whatever the material already did to its shader, and does it first", () => {
    const material = new MeshStandardMaterial();
    const order: string[] = [];
    material.onBeforeCompile = (shader) => {
      order.push("before");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nfloat alreadyThere = 1.0;");
    };
    seeThroughCat(material, [0, 0, 0], OPTIONS);
    const { fragmentShader } = compile(material);
    order.push("after");
    expect(order).toEqual(["before", "after"]);
    expect(fragmentShader).toContain("float alreadyThere = 1.0;");
    expect(fragmentShader).toContain("uniform vec3 uFocus;");
  });

  it("gives the material its own program key, built on the one it had", () => {
    const plain = new MeshStandardMaterial();
    plain.customProgramCacheKey = () => "surface-1-";
    const cut = new MeshStandardMaterial();
    cut.customProgramCacheKey = () => "surface-1-";
    seeThroughCat(cut, [0, 0, 0], OPTIONS);
    expect(plain.customProgramCacheKey()).toBe("surface-1-");
    expect(cut.customProgramCacheKey()).toBe("surface-1-|test-see-through");
    expect(cut.customProgramCacheKey()).not.toBe(plain.customProgramCacheKey());
  });
});
