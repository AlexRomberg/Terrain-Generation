import * as THREE from 'three';
import { TERRAIN_SIZE } from '../../../models/terrain';
import { SUN_POSITION } from './stage';
import { Theme } from './theme';

const FALLOFF_PER_RELIEF = 0.12;
const MAX_OPACITY = 0.5;
const MIN_RELIEF = 1e-4;
const RAYLEIGH = new THREE.Vector3(0.03, 0.07, 0.17);
const MIE = 0.9;
const MIE_ANISOTROPY = 0.6;
const SUN_SCATTER = 1;

const VERTEX_DECLARATIONS = /* glsl */ `
varying vec3 vHazePosition;
`;

const VERTEX_POSITION = /* glsl */ `
vHazePosition = transformed;
`;

const FRAGMENT_DECLARATIONS = /* glsl */ `
uniform vec3 hazeEye;
uniform vec3 hazeSunDirection;
uniform vec3 hazeSun;
uniform vec3 hazeSky;
uniform vec3 hazeRayleigh;
uniform float hazeMie;
uniform float hazeAnisotropy;
uniform float hazeBase;
uniform float hazeFalloff;
uniform float hazeDensity;
uniform float hazeLimit;
uniform float hazeExtent;
varying vec3 vHazePosition;

float hazeOpticalDepth(vec3 toEye) {
  vec2 room = hazeExtent - vHazePosition.xz * sign(toEye.xz);
  vec2 exit = room / max(abs(toEye.xz), 1e-6);
  vec3 segment = toEye * clamp(min(exit.x, exit.y), 0.0, 1.0);
  float lowest = max(min(vHazePosition.y, vHazePosition.y + segment.y) - hazeBase, 0.0);
  float rise = abs(segment.y) * hazeFalloff;
  float spread = rise > 1e-4 ? (1.0 - exp(-rise)) / rise : 1.0;
  return hazeDensity * length(segment) * exp(-hazeFalloff * lowest) * spread;
}

vec3 applyValleyHaze(vec3 light) {
  vec3 toEye = hazeEye - vHazePosition;
  float cosine = dot(normalize(-toEye), hazeSunDirection);
  float g2 = hazeAnisotropy * hazeAnisotropy;
  float rayleighPhase = 0.75 * (1.0 + cosine * cosine);
  float miePhase = (1.0 - g2) / pow(1.0 + g2 - 2.0 * hazeAnisotropy * cosine, 1.5);
  vec3 extinction = hazeRayleigh + hazeMie;
  vec3 transmittance = max(exp(-extinction * hazeOpticalDepth(toEye)), 1.0 - hazeLimit);
  vec3 sunScatter = (hazeRayleigh * rayleighPhase + hazeMie * miePhase) / extinction;
  vec3 inscatter = sunScatter * hazeSun + hazeSky;
  return light * transmittance + inscatter * (1.0 - transmittance);
}
`;

const FRAGMENT_APPLY = /* glsl */ `
outgoingLight = applyValleyHaze(outgoingLight);
`;

export class ValleyHaze {
  private readonly uniforms = {
    hazeEye: { value: new THREE.Vector3() },
    hazeSunDirection: { value: SUN_POSITION.clone().normalize() },
    hazeSun: { value: new THREE.Color().setScalar(SUN_SCATTER) },
    hazeSky: { value: new THREE.Color() },
    hazeRayleigh: { value: RAYLEIGH },
    hazeMie: { value: MIE },
    hazeAnisotropy: { value: MIE_ANISOTROPY },
    hazeBase: { value: 0 },
    hazeFalloff: { value: 1 },
    hazeDensity: { value: 0 },
    hazeLimit: { value: MAX_OPACITY },
    hazeExtent: { value: TERRAIN_SIZE / 2 },
  };
  private strength = 0;
  private falloff = 0;

  attach(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
    mesh.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_POSITION}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAGMENT_DECLARATIONS}`)
        .replace('#include <opaque_fragment>', `${FRAGMENT_APPLY}\n#include <opaque_fragment>`);
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      mesh.worldToLocal(this.uniforms.hazeEye.value.setFromMatrixPosition(camera.matrixWorld));
    };
  }

  setRange(bottom: number, top: number) {
    const relief = top - bottom;
    this.uniforms.hazeBase.value = bottom;
    this.falloff = relief > MIN_RELIEF ? relief * FALLOFF_PER_RELIEF : 0;
    this.updateDensity();
  }

  applyTheme(theme: Theme) {
    this.uniforms.hazeSky.value.set(theme.hazeSky);
    this.strength = theme.hazeStrength;
    this.updateDensity();
  }

  private updateDensity() {
    const hasRelief = this.falloff > 0;
    this.uniforms.hazeFalloff.value = hasRelief ? 1 / this.falloff : 1;
    this.uniforms.hazeDensity.value = hasRelief ? this.strength / this.falloff : 0;
  }
}
