import * as THREE from 'three';
import { RIGS, pivotArray } from './rig.js';

const FRAGMENT_TARGET = '#include <dithering_fragment>';

export const RIG_GLSL = `
attribute float aPart;
#ifdef RIG_INSTANCED
attribute vec4 aAnim;
#endif
uniform vec3 uPivot[8];
uniform vec4 uRig;
uniform vec4 uRig2;
varying float vFlash;

mat3 rigRotX(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
}

mat3 rigRotZ(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
}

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
  if (part < 4.5) return an.z >= 0.0 ? rigAtk(an.z) : swing * uRig.y;
  if (part < 5.5) return sin(an.x * 2.0) * 0.06 * an.y;
  return 0.0;
}

float towerRecoil(float t) {
  if (!(t > 0.0)) return 0.0;
  if (t < 0.06) return uRig.x * (t / 0.06);
  return uRig.x * exp(-(t - 0.06) * 9.0);
}

float towerPulse(float timeSec, float sinceShot) {
  return 1.0 + uRig.y * sin(timeSec * 2.4) + uRig.z * exp(-sinceShot * 8.0);
}

float towerDraw(float sinceShot) {
  if (!(sinceShot >= 0.0)) return 0.0;
  return uRig.w * exp(-sinceShot * 10.0);
}
`;

const UNIT_NORMAL_CODE = `
{
  objectNormal = rigRotX(rigAngle(aPart, aAnim)) * objectNormal;
  float rigSway = sin(aAnim.x * 0.5) * aAnim.y * uRig.w;
  float rigLean = aAnim.y * uRig2.y;
  objectNormal = rigRotX(rigLean) * (rigRotZ(rigSway) * objectNormal);
  if (uRig2.z > 0.0) {
    float rigStretch = 1.0 + uRig2.z * sin(aAnim.x) * aAnim.y;
    float rigSqrt = sqrt(max(rigStretch, 0.25));
    objectNormal = normalize(vec3(
      objectNormal.x * rigSqrt,
      objectNormal.y / rigStretch,
      objectNormal.z * rigSqrt
    ));
  }
}
`;

const UNIT_POSITION_CODE = `
{
  int rigSlot = int(aPart + 0.5);
  vec3 rigPivot = uPivot[rigSlot];
  transformed = rigRotX(rigAngle(aPart, aAnim)) * (transformed - rigPivot) + rigPivot;
  float rigSway = sin(aAnim.x * 0.5) * aAnim.y * uRig.w;
  float rigLean = aAnim.y * uRig2.y;
  transformed = rigRotX(rigLean) * (rigRotZ(rigSway) * transformed);
  transformed.y += abs(sin(aAnim.x)) * aAnim.y * uRig2.x;
  if (uRig2.z > 0.0) {
    float rigStretch = 1.0 + uRig2.z * sin(aAnim.x) * aAnim.y;
    float rigInv = 1.0 / sqrt(max(rigStretch, 0.25));
    transformed.x *= rigInv;
    transformed.z *= rigInv;
    transformed.y *= rigStretch;
    transformed.y += abs(sin(aAnim.x)) * uRig2.z * aAnim.y;
  }
  vFlash = aAnim.w;
}
`;

const TOWER_NORMAL_CODE = `
{
  float rigPart = aPart;
  if (abs(rigPart - 3.0) < 0.5) {
    objectNormal = rigRotX(towerDraw(aAnim.x)) * objectNormal;
  }
}
`;

const TOWER_POSITION_CODE = `
{
  float rigPart = aPart;
  float sinceShot = aAnim.x;
  float time = aAnim.y;
  if (abs(rigPart - 1.0) < 0.5) {
    transformed.z -= towerRecoil(sinceShot);
  } else if (abs(rigPart - 2.0) < 0.5) {
    vec3 rigPivot = uPivot[int(rigPart + 0.5)];
    transformed = rigPivot + (transformed - rigPivot) * towerPulse(time, sinceShot);
  } else if (abs(rigPart - 3.0) < 0.5) {
    vec3 rigPivot = uPivot[int(rigPart + 0.5)];
    transformed = rigPivot + rigRotX(towerDraw(sinceShot)) * (transformed - rigPivot);
  }
  vFlash = aAnim.w;
}
`;

const FRAGMENT_PATCH = `
{
  float rigRim = mix(0.45, 1.0, smoothstep(0.0, 0.45, abs(dot(normalize(vNormal), normalize(vViewPosition)))));
  diffuseColor.rgb *= rigRim;
  diffuseColor.rgb += vFlash * 0.3;
  gl_FragColor.rgb *= rigRim;
  gl_FragColor.rgb += vFlash * 0.3;
}
${FRAGMENT_TARGET}`;

export function replaceShaderTarget(source, target, replacement, required = true) {
  if (typeof source === 'string' && source.includes(target)) {
    return source.replace(target, replacement);
  }
  if (required) {
    throw new Error(`rigMaterial: không tìm thấy chuỗi đích bắt buộc trong shader: ${target}`);
  }
  return source;
}

function patchVertex(shader, normalCode, positionCode) {
  let vertex = shader.vertexShader;
  vertex = replaceShaderTarget(
    vertex,
    '#include <beginnormal_vertex>',
    `#include <beginnormal_vertex>\n${normalCode}`,
    true,
  );
  vertex = replaceShaderTarget(
    vertex,
    '#include <begin_vertex>',
    `#include <begin_vertex>\n${positionCode}`,
    true,
  );
  shader.vertexShader = `${RIG_GLSL}\n${vertex}`;
}

function patchFragment(shader) {
  const fragment = shader.fragmentShader;
  const patched = replaceShaderTarget(fragment, FRAGMENT_TARGET, FRAGMENT_PATCH, false);
  if (patched !== fragment) shader.fragmentShader = `varying float vFlash;\n${patched}`;
}

function createMaterial(rigName, tower) {
  if (!Object.prototype.hasOwnProperty.call(RIGS, rigName)) {
    throw new Error(`Không tìm thấy bộ xương: ${rigName}`);
  }
  const rig = RIGS[rigName];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.defines = { RIG_INSTANCED: '' };
  material.customProgramCacheKey = () => `td-${tower ? 'tower' : 'unit'}-rig-${rigName}`;

  material.onBeforeCompile = (shader) => {
    const flat = pivotArray(rigName);
    const pivots = [];
    for (let i = 0; i < flat.length; i += 3) {
      pivots.push(new THREE.Vector3(flat[i], flat[i + 1], flat[i + 2]));
    }
    shader.uniforms.uPivot = { value: pivots };

    if (tower) {
      shader.uniforms.uRig = {
        value: new THREE.Vector4(
          rigName === 'cannon' ? rig.recoil ?? 0 : 0,
          rigName === 'ice' ? rig.pulse ?? 0 : 0,
          rigName === 'ice' ? rig.shotPulse ?? 0 : 0,
          rigName === 'archer' ? rig.drawAmp ?? 0 : 0,
        ),
      };
      shader.uniforms.uRig2 = { value: new THREE.Vector4(0, 0, 0, 0) };
      patchVertex(shader, TOWER_NORMAL_CODE, TOWER_POSITION_CODE);
    } else {
      const amp = rig.amp || {};
      shader.uniforms.uRig = {
        value: new THREE.Vector4(amp.leg ?? 0, amp.arm ?? 0, amp.atk ?? 0, amp.sway ?? 0),
      };
      shader.uniforms.uRig2 = {
        value: new THREE.Vector4(
          amp.bob ?? 0,
          amp.lean ?? 0,
          typeof rig.squash === 'number' ? rig.squash : 0,
          typeof rig.hopHz === 'number' ? rig.hopHz : 0,
        ),
      };
      patchVertex(shader, UNIT_NORMAL_CODE, UNIT_POSITION_CODE);
    }

    patchFragment(shader);
  };

  return material;
}

export function createRigMaterial(rigName) {
  return createMaterial(rigName, false);
}

export function createTowerRigMaterial(rigName) {
  return createMaterial(rigName, true);
}
