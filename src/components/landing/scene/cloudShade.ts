import type * as THREE from "three";
import { S } from "../state";
import { nearFade } from "./nearFade";

/**
 * Patch for the instanced cloud puffs (MeshStandardMaterial). Lit like plain white puffs, then shaded
 * by where each puff sits relative to the sun (its instance centre, so a whole puff turns at once):
 *  - warm along the terminator,
 *  - a bright rim (silver lining) when the camera looks toward the sun through it,
 *  - darker past the terminator, so night-side clouds read as cloud, not grey rock.
 * Keeps nearFade, so the opening shot still slips through the deck.
 */
export function cloudShade(shader: THREE.WebGLProgramParametersWithUniforms) {
  nearFade(shader);
  shader.uniforms.uSun = { value: S.sunDir };
  shader.uniforms.uCenter = { value: S.planetPos };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform vec3 uSun; uniform vec3 uCenter; varying float vDay; varying float vBack;")
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
  #ifdef USE_INSTANCING
    vec4 cW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #else
    vec4 cW = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #endif
  vDay = dot(normalize(cW.xyz - uCenter), uSun);
  vBack = max(dot(normalize(cW.xyz - cameraPosition), uSun), 0.0);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vDay; varying float vBack;")
    .replace(
      "#include <opaque_fragment>",
      `float cDay = smoothstep(-0.18, 0.3, vDay);
  float cDusk = exp(-pow((vDay - 0.04) / 0.16, 2.0));
  outgoingLight *= mix(vec3(1.0), vec3(1.0, 0.8, 0.62), cDusk * 0.55);
  float cFres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
  // kept well under the bloom threshold: at 1.3 a puff right between the camera and the sun bloomed into a white disc
  outgoingLight += vec3(1.0, 0.86, 0.7) * cFres * pow(vBack, 6.0) * smoothstep(-0.3, 0.1, vDay) * 0.35;
  // night side: darker, never thinner. Fading alpha here showed through as hard-edged holes, because the puffs
  // are one instanced mesh that writes depth and is not sorted (a near translucent puff cut out the ones behind it)
  outgoingLight = mix(outgoingLight, vec3(0.03, 0.045, 0.08), (1.0 - cDay) * 0.55);
  #include <opaque_fragment>`,
    );
}
