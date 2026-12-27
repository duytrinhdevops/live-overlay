import * as THREE from 'three';
import { PART, RIGS, pivotArray } from '../assets/rigs.js';

function smoothstepJS(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function rigAtkJS(a, rigName = 'soldier') {
  const amp = RIGS[rigName].amp;
  const up = smoothstepJS(0, 0.35, a);
  const down = smoothstepJS(0.40, 0.55, a);
  const back = smoothstepJS(0.70, 1.0, a);
  const angle = (up + (-0.1 - up) * down) * (1 - back) * amp.atk;
  return angle === 0 ? 0 : angle;
}

export function rigAngleJS(part, phase, walk, attack, rigName = 'soldier') {
  const amp = RIGS[rigName].amp;
  const swing = Math.sin(phase) * walk;

  if (part === PART.BODY) return 0;
  if (part === PART.LEG_L) return swing * amp.leg;
  if (part === PART.LEG_R) {
    const angle = -swing * amp.leg;
    return angle === 0 ? 0 : angle;
  }
  if (part === PART.ARM_L) {
    const angle = -swing * amp.arm;
    return angle === 0 ? 0 : angle;
  }
  if (part === PART.ARM_R) return attack >= 0 ? rigAtkJS(attack, rigName) : swing * amp.arm;
  if (part === PART.HEAD) return Math.sin(phase * 2) * 0.06 * walk;
  if (part === PART.CAPE) {
    const angle = -(0.12 + 0.35 * walk + 0.1 * Math.sin(phase * 0.7)) * amp.cape;
    return angle === 0 ? 0 : angle;
  }
  return 0;
}

export const RIG_GLSL_FUNCS = `
float rigAtk(float a) {
  float up = smoothstep(0.0, 0.35, a);
  float down = smoothstep(0.40, 0.55, a);
  float back = smoothstep(0.70, 1.0, a);
  return mix(up, -0.1, down) * (1.0 - back) * uRig.z;
}
float rigAngle(float part, vec4 an) {
  if (part < 0.5) return 0.0;
  float swing = sin(an.x) * an.y;
  if (part < 1.5) return swing * uRig.x;
  if (part < 2.5) return -swing * uRig.x;
  if (part < 3.5) return -swing * uRig.y;
  if (part < 4.5) {
    return an.z >= 0.0 ? rigAtk(an.z) : swing * uRig.y;
  }
  if (part < 5.5) return sin(an.x * 2.0) * 0.06 * an.y;
  return -(0.12 + 0.35 * an.y + 0.1 * sin(an.x * 0.7)) * uRig.w;
}
mat3 rigRotX(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
}
`;

function replaceShaderTarget(source, target, replacement) {
  if (typeof source !== 'string' || !source.includes(target)) {
    throw new Error(`rigMaterial: không tìm thấy chuỗi đích trong vertex shader: ${target}`);
  }
  return source.replace(target, replacement);
}

export function createRigMaterial(rigName, { instanced = false } = {}) {
  const amp = RIGS[rigName].amp;
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.defines = instanced ? { RIG_INSTANCED: '' } : {};
  material.userData.uAnim = new THREE.Vector4(0, 0, -1, 0);
  material.customProgramCacheKey = () => 'rig-' + rigName + (instanced ? '-i' : '');

  material.onBeforeCompile = (shader) => {
    const flatPivots = pivotArray(rigName);
    const pivots = [];
    for (let i = 0; i < flatPivots.length; i += 3) {
      pivots.push(new THREE.Vector3(flatPivots[i], flatPivots[i + 1], flatPivots[i + 2]));
    }
    shader.uniforms.uPivot = { value: pivots };
    shader.uniforms.uRig = { value: new THREE.Vector4(amp.leg, amp.arm, amp.atk, amp.cape) };
    if (!instanced) {
      shader.uniforms.uAnim = { value: material.userData.uAnim };
    }

    const declarations = `attribute float aPart;
uniform vec3 uPivot[8];
uniform vec4 uRig;
#ifdef RIG_INSTANCED
attribute vec4 aAnim;
#else
uniform vec4 uAnim;
#endif
${RIG_GLSL_FUNCS}`;

    let vertexShader = shader.vertexShader;
    vertexShader = replaceShaderTarget(vertexShader, 'void main() {', `${declarations}void main() {`);
    vertexShader = replaceShaderTarget(
      vertexShader,
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
#ifdef RIG_INSTANCED
vec4 rigAn = aAnim;
#else
vec4 rigAn = uAnim;
#endif
mat3 rigR = rigRotX(rigAngle(aPart, rigAn));
objectNormal = rigR * objectNormal;`,
    );
    vertexShader = replaceShaderTarget(
      vertexShader,
      '#include <begin_vertex>',
      `#include <begin_vertex>
{ vec3 pv = uPivot[int(aPart + 0.5)]; transformed = rigR * (transformed - pv) + pv; }`,
    );
    shader.vertexShader = vertexShader;
  };

  return material;
}
