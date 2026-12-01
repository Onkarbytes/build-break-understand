import type * as THREE from "three";

/**
 * Patch for a lit material: fragments fade out as they get within a few units of the camera, then drop.
 * The opening shot flies through the cloud shells, and without this a puff could sit across the lens as
 * a flat grey wedge; with it the camera slips through the deck (the fog flash in the DOM sells the punch).
 */
export function nearFade(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <alphamap_fragment>",
    "#include <alphamap_fragment>\n  diffuseColor.a *= smoothstep(1.5, 6.0, length(vViewPosition));\n  if (diffuseColor.a < 0.03) discard;",
  );
}
