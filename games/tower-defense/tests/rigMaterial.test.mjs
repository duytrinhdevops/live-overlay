import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RIGS, pivotArray } from '../src/render/rig.js';
import {
  RIG_GLSL,
  createRigMaterial,
  createTowerRigMaterial,
  replaceShaderTarget,
} from '../src/render/rigMaterial.js';

const EPS = 1e-6;
const DEFAULT_VERTEX = [
  'void main() {',
  '#include <beginnormal_vertex>',
  '#include <begin_vertex>',
  '}',
].join('\n');
const DEFAULT_FRAGMENT = '#include <dithering_fragment>';

function mockShader(vertexShader = DEFAULT_VERTEX, fragmentShader = DEFAULT_FRAGMENT) {
  return { vertexShader, fragmentShader, uniforms: {} };
}

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) <= EPS, `${label}: nhận ${actual}, mong đợi ${expected}`);
}

function assertPivotUniform(uniform, rigName) {
  assert.equal(uniform.value.length, 8, `${rigName}: uPivot phải có 8 phần tử`);
  const flat = pivotArray(rigName);
  for (let slot = 0; slot < 8; slot += 1) {
    const pivot = uniform.value[slot];
    assert.ok(pivot instanceof THREE.Vector3, `${rigName}: uPivot[${slot}] phải là Vector3`);
    close(pivot.x, flat[slot * 3], `${rigName}: uPivot[${slot}].x`);
    close(pivot.y, flat[slot * 3 + 1], `${rigName}: uPivot[${slot}].y`);
    close(pivot.z, flat[slot * 3 + 2], `${rigName}: uPivot[${slot}].z`);
  }
}

function assertFragmentPatch(shader) {
  assert.ok(shader.fragmentShader.includes('varying float vFlash;'));
  assert.ok(shader.fragmentShader.includes('diffuseColor.rgb += vFlash * 0.3;'));
  assert.ok(
    shader.fragmentShader.includes(
      'smoothstep(0.0, 0.45, abs(dot(normalize(vNormal), normalize(vViewPosition))))',
    ),
  );
  assert.ok(shader.fragmentShader.includes('#include <dithering_fragment>'));
}

try {
  assert.equal(typeof RIG_GLSL, 'string');
  for (const token of ['aPart', 'aAnim', 'uPivot', 'uRig', 'uRig2', 'towerRecoil', 'towerPulse', 'towerDraw']) {
    assert.ok(RIG_GLSL.includes(token), `RIG_GLSL thiếu ${token}`);
  }

  for (const rigName of ['goblin', 'orc', 'boss', 'slime']) {
    const material = createRigMaterial(rigName);
    assert.ok(material instanceof THREE.MeshLambertMaterial);
    assert.equal(material.vertexColors, true);
    assert.equal(material.defines.RIG_INSTANCED, '');

    const shader = mockShader();
    material.onBeforeCompile(shader);
    for (const token of ['attribute float aPart;', 'attribute vec4 aAnim;', 'uniform vec3 uPivot[8];']) {
      assert.ok(shader.vertexShader.includes(token), `${rigName}: vertex thiếu ${token}`);
    }
    assert.ok(shader.vertexShader.includes('#include <beginnormal_vertex>'));
    assert.ok(shader.vertexShader.includes('#include <begin_vertex>'));
    assertPivotUniform(shader.uniforms.uPivot, rigName);
    assert.ok(shader.uniforms.uRig.value instanceof THREE.Vector4);
    assert.ok(shader.uniforms.uRig2.value instanceof THREE.Vector4);

    const rig = RIGS[rigName];
    const amp = rig.amp || {};
    close(shader.uniforms.uRig.value.x, amp.leg ?? 0, `${rigName}: uRig.x`);
    close(shader.uniforms.uRig.value.y, amp.arm ?? 0, `${rigName}: uRig.y`);
    close(shader.uniforms.uRig.value.z, amp.atk ?? 0, `${rigName}: uRig.z`);
    close(shader.uniforms.uRig.value.w, amp.sway ?? 0, `${rigName}: uRig.w`);
    close(shader.uniforms.uRig2.value.x, amp.bob ?? 0, `${rigName}: uRig2.x`);
    close(shader.uniforms.uRig2.value.y, amp.lean ?? 0, `${rigName}: uRig2.y`);
    close(shader.uniforms.uRig2.value.z, rig.squash ?? 0, `${rigName}: uRig2.z`);
    close(shader.uniforms.uRig2.value.w, rig.hopHz ?? 0, `${rigName}: uRig2.w`);
    assertFragmentPatch(shader);
  }

  for (const rigName of ['cannon', 'ice', 'archer']) {
    const material = createTowerRigMaterial(rigName);
    assert.ok(material instanceof THREE.MeshLambertMaterial);
    assert.equal(material.vertexColors, true);
    assert.equal(material.defines.RIG_INSTANCED, '');

    const shader = mockShader();
    material.onBeforeCompile(shader);
    for (const token of ['attribute float aPart;', 'attribute vec4 aAnim;', 'uPivot[int(rigPart + 0.5)]']) {
      assert.ok(shader.vertexShader.includes(token), `${rigName}: vertex thiếu ${token}`);
    }
    assert.ok(shader.vertexShader.includes('towerRecoil(sinceShot)'));
    assert.ok(shader.vertexShader.includes('towerPulse(time, sinceShot)'));
    assert.ok(shader.vertexShader.includes('towerDraw(sinceShot)'));
    assertPivotUniform(shader.uniforms.uPivot, rigName);
    assert.ok(shader.uniforms.uRig.value instanceof THREE.Vector4);
    assert.ok(shader.uniforms.uRig2.value instanceof THREE.Vector4);
    assertFragmentPatch(shader);
  }

  const goblinShader = mockShader();
  createRigMaterial('goblin').onBeforeCompile(goblinShader);
  assert.ok(!goblinShader.vertexShader.includes('-aAnim.y * uRig2.y'));
  assert.ok(goblinShader.vertexShader.includes('aAnim.y * uRig2.y'));
  assert.ok(!goblinShader.vertexShader.includes('sin(aAnim.x * uRig2.w)'));

  const slimeShader = mockShader();
  createRigMaterial('slime').onBeforeCompile(slimeShader);
  assert.ok(!slimeShader.vertexShader.includes('sin(aAnim.x * uRig2.w)'));
  assert.ok(slimeShader.vertexShader.includes('1.0 + uRig2.z * sin(aAnim.x) * aAnim.y'));
  assert.ok(slimeShader.vertexShader.includes('abs(sin(aAnim.x)) * uRig2.z * aAnim.y'));

  const goblin = createRigMaterial('goblin');
  const goblinAgain = createRigMaterial('goblin');
  const orc = createRigMaterial('orc');
  const cannon = createTowerRigMaterial('cannon');
  const ice = createTowerRigMaterial('ice');
  assert.equal(goblin.customProgramCacheKey(), goblinAgain.customProgramCacheKey());
  assert.notEqual(goblin.customProgramCacheKey(), orc.customProgramCacheKey());
  assert.notEqual(goblin.customProgramCacheKey(), cannon.customProgramCacheKey());
  assert.notEqual(cannon.customProgramCacheKey(), ice.customProgramCacheKey());

  assert.throws(() => createRigMaterial('sai-ten'), /Không tìm thấy bộ xương/);
  assert.throws(() => createRigMaterial('toString'), /Không tìm thấy bộ xương/);
  assert.throws(() => createTowerRigMaterial('sai-ten'), /Không tìm thấy bộ xương/);

  const missingNormal = mockShader('void main() {\n#include <begin_vertex>\n}');
  assert.throws(
    () => createRigMaterial('goblin').onBeforeCompile(missingNormal),
    (error) => error instanceof Error && /không tìm thấy/i.test(error.message)
      && error.message.includes('bắt buộc') && error.message.includes('beginnormal_vertex'),
  );

  const missingPosition = mockShader('void main() {\n#include <beginnormal_vertex>\n}');
  assert.throws(
    () => createTowerRigMaterial('cannon').onBeforeCompile(missingPosition),
    (error) => error instanceof Error && /không tìm thấy/i.test(error.message)
      && error.message.includes('bắt buộc') && error.message.includes('begin_vertex'),
  );

  assert.throws(
    () => replaceShaderTarget('abc', 'missing', 'x', true),
    /không tìm thấy chuỗi đích bắt buộc/,
  );
  assert.equal(replaceShaderTarget('abc', 'missing', 'x', false), 'abc');

  const noDither = mockShader(DEFAULT_VERTEX, 'void main() {}');
  assert.doesNotThrow(() => createRigMaterial('slime').onBeforeCompile(noDither));
  assert.equal(noDither.fragmentShader, 'void main() {}');
  assert.ok(noDither.vertexShader.includes('aPart'));
  assert.ok(noDither.vertexShader.includes('aAnim'));
  assert.ok(noDither.vertexShader.includes('uPivot'));

  for (const [make, rigName] of [[createRigMaterial, 'goblin'], [createTowerRigMaterial, 'cannon']]) {
    const shader = {
      vertexShader: THREE.ShaderLib.lambert.vertexShader,
      fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
      uniforms: {},
    };
    assert.doesNotThrow(() => make(rigName).onBeforeCompile(shader));
    assert.ok(shader.vertexShader.includes('aPart'));
    assert.ok(shader.fragmentShader.includes('varying float vFlash;'));
    assert.ok(shader.fragmentShader.includes('rigRim'));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  geometry.setAttribute('aPart', new THREE.Float32BufferAttribute([0, 1, 2], 1));
  geometry.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(8), 4));
  const material = createRigMaterial('goblin');
  const mesh = new THREE.InstancedMesh(geometry, material, 2);
  const scene = new THREE.Scene();
  scene.add(mesh);
  assert.equal(mesh.material, material);
  assert.equal(mesh.count, 2);
  assert.equal(geometry.getAttribute('aPart').itemSize, 1);
  assert.equal(geometry.getAttribute('aAnim').itemSize, 4);
  geometry.dispose();
  material.dispose();

  console.log('rigMaterial.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
