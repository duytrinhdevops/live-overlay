import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PART, RIGS } from '../src/assets/rigs.js';
import {
  RIG_GLSL_FUNCS,
  createRigMaterial,
  rigAngleJS,
  rigAtkJS,
} from '../src/render/rigMaterial.js';

function approx(actual, expected, epsilon = 1e-9) {
  assert.ok(
    Math.abs(actual - expected) <= epsilon,
    `kỳ vọng ${expected}±${epsilon}, nhận ${actual}`,
  );
}

function makeShader(vertexShader = THREE.ShaderLib.lambert.vertexShader) {
  return { uniforms: {}, vertexShader, fragmentShader: '' };
}

try {
  assert.equal(typeof rigAtkJS, 'function');
  assert.equal(typeof rigAngleJS, 'function');
  assert.equal(typeof createRigMaterial, 'function');
  assert.equal(typeof RIG_GLSL_FUNCS, 'string');
  assert.ok(RIG_GLSL_FUNCS.includes('float rigAtk(float a)'));
  assert.ok(RIG_GLSL_FUNCS.includes('float rigAngle(float part, vec4 an)'));
  assert.ok(RIG_GLSL_FUNCS.includes('mat3 rigRotX(float a)'));

  assert.equal(rigAtkJS(0), 0);
  assert.ok(rigAtkJS(0.2) > 0);
  approx(rigAtkJS(0.35), 2.7, 0.1);
  assert.ok(rigAtkJS(0.5) < rigAtkJS(0.35));
  assert.equal(rigAtkJS(1.0), 0);
  approx(rigAtkJS(0.35, 'giant'), RIGS.giant.amp.atk, 0.1);

  const phase = 1.1;
  const walk = 0.8;
  const attack = -1;
  for (const rigName of Object.keys(RIGS)) {
    for (const a of [0, 0.3, 0.5, 1, -1]) {
      assert.equal(rigAngleJS(PART.BODY, phase, walk, a, rigName), 0);
    }
  }

  const legL = rigAngleJS(PART.LEG_L, phase, walk, attack, 'soldier');
  const legR = rigAngleJS(PART.LEG_R, phase, walk, attack, 'soldier');
  const armL = rigAngleJS(PART.ARM_L, phase, walk, attack, 'soldier');
  assert.equal(legL, -legR);
  assert.ok(armL * legR > 0, 'tay trái phải cùng dấu với chân phải');

  approx(
    rigAngleJS(PART.ARM_R, phase, walk, 0.3, 'soldier'),
    rigAtkJS(0.3, 'soldier'),
  );
  approx(
    rigAngleJS(PART.ARM_R, phase, walk, -1, 'soldier'),
    Math.sin(phase) * walk * RIGS.soldier.amp.arm,
  );
  assert.notEqual(rigAngleJS(PART.CAPE, phase, walk, attack, 'hero'), 0);
  assert.equal(rigAngleJS(PART.CAPE, phase, walk, attack, 'soldier'), 0);

  const instanced = createRigMaterial('soldier', { instanced: true });
  assert.ok(instanced instanceof THREE.MeshLambertMaterial);
  assert.equal(instanced.vertexColors, true);
  assert.ok(Object.prototype.hasOwnProperty.call(instanced.defines, 'RIG_INSTANCED'));
  assert.equal(instanced.defines.RIG_INSTANCED, '');
  assert.ok(instanced.userData.uAnim instanceof THREE.Vector4);

  const instancedShader = makeShader();
  instanced.onBeforeCompile(instancedShader);
  assert.ok(instancedShader.vertexShader.includes('rigAngle(aPart'));
  assert.ok(instancedShader.vertexShader.includes('rigRotX'));
  assert.ok(instancedShader.vertexShader.includes('attribute vec4 aAnim'));
  assert.equal(instancedShader.uniforms.uPivot.value.length, 8);
  assert.ok(instancedShader.uniforms.uPivot.value.every((pivot) => pivot instanceof THREE.Vector3));
  assert.ok(instancedShader.uniforms.uRig.value instanceof THREE.Vector4);
  assert.equal(instancedShader.uniforms.uAnim, undefined);

  const giant = createRigMaterial('giant');
  assert.deepEqual(giant.defines, {});
  const giantShader = makeShader();
  giant.onBeforeCompile(giantShader);
  assert.equal(giantShader.uniforms.uAnim.value, giant.userData.uAnim);
  assert.ok(giantShader.vertexShader.includes('uniform vec4 uAnim;'));
  assert.ok(giantShader.vertexShader.includes('rigAngle(aPart'));
  assert.ok(giantShader.vertexShader.includes('rigRotX'));
  assert.equal(giantShader.uniforms.uPivot.value.length, 8);
  assert.deepEqual(
    [
      giantShader.uniforms.uRig.value.x,
      giantShader.uniforms.uRig.value.y,
      giantShader.uniforms.uRig.value.z,
      giantShader.uniforms.uRig.value.w,
    ],
    [
      RIGS.giant.amp.leg,
      RIGS.giant.amp.arm,
      RIGS.giant.amp.atk,
      RIGS.giant.amp.cape,
    ],
  );

  const brokenShaders = [
    '#include <beginnormal_vertex>\n#include <begin_vertex>',
    'void main() {\n#include <begin_vertex>\n}',
    'void main() {\n#include <beginnormal_vertex>\n}',
  ];
  for (const brokenVertexShader of brokenShaders) {
    assert.throws(
      () => instanced.onBeforeCompile(makeShader(brokenVertexShader)),
      Error,
    );
  }

  const sameRigA = createRigMaterial('hero', { instanced: true });
  const sameRigB = createRigMaterial('hero', { instanced: true });
  assert.equal(sameRigA.customProgramCacheKey(), sameRigB.customProgramCacheKey());

  const otherRig = createRigMaterial('giant', { instanced: true });
  assert.notEqual(sameRigA.customProgramCacheKey(), otherRig.customProgramCacheKey());

  const nonInstanced = createRigMaterial('hero');
  assert.notEqual(sameRigA.customProgramCacheKey(), nonInstanced.customProgramCacheKey());

  console.log('rig-material.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
