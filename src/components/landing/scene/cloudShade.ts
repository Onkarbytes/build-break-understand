import type * as THREE from "three";
import { PLANET_RADIUS } from "@/lib/planet";
import { S } from "../state";
import { nearFade } from "./nearFade";

/**
 * Patch for the instanced cloud puffs (MeshStandardMaterial). Each puff is shaded by where its instance
 * centre sits relative to the sun and the camera (so a whole puff changes at once):
 *  - limb: seen from afar, a puff shrinks to nothing as it nears the planet's silhouette. Puffs sit above the
 *    terrain, so at the limb they hung in space past the planet's outline as flat discs and stacked towers.
 *    Shrinking (not fading) keeps them opaque: the puffs are one unsorted instanced mesh that writes depth, and
 *    translucent puffs cut hard holes in the ones behind them. Off while the camera is low (the opening shot
 *    flies through the deck and wants the side-on puffs).
 *  - warm along the terminator, a faint rim when backlit (kept under the bloom threshold), darker at night,
 *    so the dive no longer shows grey rocks.
 * Keeps nearFade, so the opening shot still slips through the deck.
 */
export function cloudShade(shader: THREE.WebGLProgramParametersWithUniforms) {
  nearFade(shader);
  shader.uniforms.uSun = { value: S.sunDir };
  shader.uniforms.uCenter = { value: S.planetPos };
  shader.uniforms.uR = { value: PLANET_RADIUS };
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nuniform vec3 uSun; uniform vec3 uCenter; uniform float uR; varying float vDay; varying float vBack; varying float vEdge;")
    .replace(
      "#include <project_vertex>",
      `#ifdef USE_INSTANCING
    vec4 cW = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #else
    vec4 cW = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  #endif
  vec3 cUp = normalize(cW.xyz - uCenter);
  vec3 cToCam = normalize(cameraPosition - cW.xyz);
  // far views only (the establishing shot sits ~6 radii out): from low orbit the shrunken horizon puffs read as grit
  float cFar = smoothstep(2.6 * uR, 4.0 * uR, length(cameraPosition - uCenter));
  // full size over the middle of the disc, shrinking across the outer ring (reads as foreshortening), gone at the edge
  float cFace = dot(cUp, cToCam);
  transformed *= mix(1.0, smoothstep(0.15, 0.8, cFace), cFar);
  vEdge = (1.0 - smoothstep(0.15, 0.8, cFace)) * cFar;
  vDay = dot(cUp, uSun);
  vBack = max(dot(-cToCam, uSun), 0.0);
  #include <project_vertex>`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vDay; varying float vBack; varying float vEdge;")
    .replace(
      "#include <opaque_fragment>",
      `float cDay = smoothstep(-0.18, 0.3, vDay);
  float cDusk = exp(-pow((vDay - 0.04) / 0.16, 2.0));
  outgoingLight *= mix(vec3(1.0), vec3(1.0, 0.8, 0.62), cDusk * 0.55);
  float cFres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);
  outgoingLight += vec3(1.0, 0.86, 0.7) * cFres * pow(vBack, 6.0) * cDay * 0.35; // no rim at all on the night side
  outgoingLight = mix(outgoingLight, vec3(0.03, 0.045, 0.08), (1.0 - cDay) * 0.55);
  // toward the limb, puffs sink into the atmosphere (dimmer, bluer) instead of stacking into a bright white wall
  outgoingLight = mix(outgoingLight, outgoingLight * vec3(0.42, 0.56, 0.8) * 0.6, vEdge);
  #include <opaque_fragment>`,
    );
}
