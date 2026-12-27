import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  generateGroundPixels,
  makeGroundTexture,
  generateStonePathPixels,
  makeStonePathTexture,
  generateSpritePixels,
  makeSpriteTexture,
} from '../src/assets/textures.js';

try {
  const size = 64;
  const ground = generateGroundPixels(size, 12345);
  assert.ok(ground instanceof Uint8Array, 'ground phải là Uint8Array');
  assert.equal(ground.length, size * size * 4, 'ground đủ size*size*4 byte');

  // Cùng seed -> giống hệt; khác seed -> khác.
  const groundSame = generateGroundPixels(size, 12345);
  const groundOther = generateGroundPixels(size, 12346);
  assert.deepEqual(ground, groundSame, 'cùng seed phải cho cùng pixel');
  assert.notDeepEqual(ground, groundOther, 'khác seed phải cho pixel khác');

  // Alpha nền luôn 255; màu cỏ nằm trong khoảng xanh lục mong đợi.
  for (let i = 0; i < ground.length; i += 4) {
    assert.equal(ground[i + 3], 255, `alpha ground phải là 255 tại byte ${i + 3}`);
    assert.ok(ground[i] >= 90 && ground[i] <= 120, `R ngoài khoảng: ${ground[i]}`);
    assert.ok(ground[i + 1] >= 170 && ground[i + 1] <= 210, `G ngoài khoảng: ${ground[i + 1]}`);
    assert.ok(ground[i + 2] >= 60 && ground[i + 2] <= 95, `B ngoài khoảng: ${ground[i + 2]}`);
  }

  const sprite = generateSpritePixels(size);
  assert.ok(sprite instanceof Uint8Array, 'sprite phải là Uint8Array');
  assert.equal(sprite.length, size * size * 4, 'sprite đủ size*size*4 byte');

  const centerIndex = ((size / 2) * size + size / 2) * 4;
  assert.ok(sprite[centerIndex + 3] > 200, 'tâm chấm phải gần đục (alpha > 200)');
  for (const [x, y] of [[0, 0], [size - 1, 0], [0, size - 1], [size - 1, size - 1]]) {
    const cornerIndex = (y * size + x) * 4;
    assert.equal(sprite[cornerIndex + 3], 0, `góc (${x},${y}) phải trong suốt`);
  }
  // Điểm trắng.
  assert.equal(sprite[centerIndex], 255);
  assert.equal(sprite[centerIndex + 1], 255);
  assert.equal(sprite[centerIndex + 2], 255);

  const groundTexture = makeGroundTexture();
  assert.equal(groundTexture.image.width, 256, 'ground mặc định rộng 256');
  assert.equal(groundTexture.image.height, 256, 'ground mặc định cao 256');
  assert.ok(groundTexture.image.data instanceof Uint8Array);
  assert.equal(groundTexture.image.data.length, 256 * 256 * 4);
  assert.equal(groundTexture.wrapS, THREE.RepeatWrapping);
  assert.equal(groundTexture.wrapT, THREE.RepeatWrapping);
  assert.equal(groundTexture.colorSpace, THREE.SRGBColorSpace);
  assert.equal(groundTexture.magFilter, THREE.LinearFilter);
  assert.equal(groundTexture.minFilter, THREE.LinearMipmapLinearFilter);
  assert.equal(groundTexture.generateMipmaps, true);
  assert.ok(groundTexture.version > 0, 'needsUpdate phải được bật');

  const stone = generateStonePathPixels(size, 12345);
  assert.ok(stone instanceof Uint8Array, 'stone phải là Uint8Array');
  assert.equal(stone.length, size * size * 4, 'stone đủ size*size*4 byte');

  const stoneSame = generateStonePathPixels(size, 12345);
  const stoneOther = generateStonePathPixels(size, 12346);
  assert.deepEqual(stone, stoneSame, 'cùng seed phải cho cùng pixel đá');
  assert.notDeepEqual(stone, stoneOther, 'khác seed phải cho pixel đá khác');

  // Cột ngoài cùng trong suốt dần; giữa đường đá đục hoàn toàn.
  for (let y = 0; y < size; y += 1) {
    const edgeIndex = (y * size) * 4;
    assert.ok(stone[edgeIndex + 3] < 40, `alpha mép trái phải < 40 tại y=${y}`);
  }
  const stoneCenterIndex = ((size / 2) * size + size / 2) * 4;
  assert.equal(stone[stoneCenterIndex + 3], 255, 'giữa đường đá phải alpha 255');

  // Dải giữa có cả gạch sáng lẫn khe tối.
  let sawBright = false;
  let sawMortar = false;
  const left = Math.ceil(size * 0.12);
  const right = Math.floor(size * 0.88);
  for (let y = 0; y < size; y += 1) {
    for (let x = left; x < right; x += 1) {
      const index = (y * size + x) * 4;
      const luminance = (stone[index] + stone[index + 1] + stone[index + 2]) / 3;
      if (luminance > 170) sawBright = true;
      if (luminance < 150) sawMortar = true;
    }
  }
  assert.ok(sawBright, 'dải giữa phải có pixel đá sáng (> 170)');
  assert.ok(sawMortar, 'dải giữa phải có pixel khe tối (< 150)');

  const stoneTexture = makeStonePathTexture();
  assert.equal(stoneTexture.image.width, 256, 'stone mặc định rộng 256');
  assert.equal(stoneTexture.image.height, 256, 'stone mặc định cao 256');
  assert.equal(stoneTexture.wrapS, THREE.ClampToEdgeWrapping);
  assert.equal(stoneTexture.wrapT, THREE.RepeatWrapping);
  assert.equal(stoneTexture.magFilter, THREE.LinearFilter);
  assert.equal(stoneTexture.minFilter, THREE.LinearFilter);
  assert.equal(stoneTexture.colorSpace, THREE.SRGBColorSpace);
  assert.ok(stoneTexture.version > 0, 'needsUpdate phải được bật');

  const spriteTexture = makeSpriteTexture();
  assert.equal(spriteTexture.image.width, 64, 'sprite mặc định rộng 64');
  assert.equal(spriteTexture.wrapS, THREE.ClampToEdgeWrapping);
  assert.equal(spriteTexture.wrapT, THREE.ClampToEdgeWrapping);
  assert.equal(spriteTexture.magFilter, THREE.LinearFilter);
  assert.equal(spriteTexture.minFilter, THREE.LinearFilter);
  assert.ok(spriteTexture.version > 0, 'needsUpdate phải được bật');

  console.log('PASS tests/textures.test.mjs');
} catch (error) {
  console.error('FAIL tests/textures.test.mjs');
  console.error(error);
  process.exit(1);
}
