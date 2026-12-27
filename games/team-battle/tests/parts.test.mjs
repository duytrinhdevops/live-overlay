import assert from 'node:assert/strict';
import {
  PAL,
  TEAM_PAL,
  box,
  createPartBuilder,
  octa,
  shade,
  teamTones,
} from '../src/assets/parts.js';

try {
  // Hai khối đặt cao hơn mặt sân vẫn phải được đưa chân về minY = 0.
  const { add, finish } = createPartBuilder();
  add(box(1, 0.6, 1), PAL.red, [0, 0.5, 0]);
  add(box(0.8, 1, 0.8), PAL.cyan, [1.2, 0.9, 0]);
  const geometry = finish();

  for (const key of ['position', 'normal', 'color']) {
    assert.ok(geometry.getAttribute(key), `thiếu thuộc tính ${key}`);
  }
  assert.equal(geometry.getAttribute('uv'), undefined, 'không được còn thuộc tính uv');
  geometry.computeBoundingBox();
  assert.ok(
    Math.abs(geometry.boundingBox.min.y) < 1e-6,
    `minY phải bằng 0, nhận ${geometry.boundingBox.min.y}`,
  );

  assert.equal(shade(0x808080, 2), 0xffffff);
  assert.equal(shade(0x808080, 0.5), 0x404040);
  assert.equal(teamTones(0xfe2c55).dark, 0x9b1233);
  assert.equal(teamTones(0x25f4ee).light, TEAM_PAL[1].light);

  const customTones = teamTones(0x123456);
  assert.deepEqual(Object.keys(customTones).sort(), ['dark', 'light', 'main']);
  assert.ok(Object.values(customTones).every((value) => typeof value === 'number'));
  assert.equal(customTones.dark, shade(0x123456, 0.6));
  assert.equal(customTones.light, shade(0x123456, 1.3));

  assert.ok(octa(1).attributes.position.count > 0);

  // Hình vốn đã non-indexed (octa) không được sinh cảnh báo toNonIndexed.
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const probe = createPartBuilder();
    probe.add(octa(1), PAL.gold, [0, 1, 0]);
    probe.add(box(1, 1, 1), PAL.steel, [0, 0.5, 0]);
    probe.finish();
  } finally {
    console.warn = originalWarn;
  }
  assert.ok(
    !warnings.some((line) => line.includes('toNonIndexed')),
    `không được cảnh báo toNonIndexed, nhận: ${warnings.join(' | ')}`,
  );

  assert.ok(PAL.red === 0xfe2c55 && PAL.grass === 0x6dbd4b);

  const builder = createPartBuilder();
  const shapeA = box(1, 1, 1);
  const shapeB = octa(1);
  const countA = shapeA.index ? shapeA.index.count : shapeA.attributes.position.count;
  const countB = shapeB.index ? shapeB.index.count : shapeB.attributes.position.count;
  builder.setPart(2);
  builder.add(shapeA, PAL.red, [0, 0.5, 0]);
  builder.setPart(0);
  builder.add(shapeB, PAL.cyan, [0, 1, 0]);
  const tagged = builder.finish();

  assert.ok(tagged.attributes.aPart, 'thiếu thuộc tính aPart');
  assert.equal(tagged.attributes.aPart.itemSize, 1);
  assert.equal(tagged.attributes.aPart.count, countA + countB);
  for (let i = 0; i < countA; i += 1) {
    assert.equal(tagged.attributes.aPart.array[i], 2, `đỉnh ${i} phải thuộc bộ phận 2`);
  }
  for (let i = 0; i < countB; i += 1) {
    assert.equal(tagged.attributes.aPart.array[countA + i], 0, `đỉnh ${countA + i} phải thuộc bộ phận 0`);
  }

  const defaultBuilder = createPartBuilder();
  defaultBuilder.add(box(1, 1, 1), PAL.gold, [0, 0.5, 0]);
  const defaultTagged = defaultBuilder.finish();
  assert.ok(defaultTagged.attributes.aPart, 'thiếu thuộc tính aPart mặc định');
  assert.equal(defaultTagged.attributes.aPart.itemSize, 1);
  assert.ok(
    Array.from(defaultTagged.attributes.aPart.array).every((value) => value === 0),
    'aPart mặc định phải toàn 0',
  );

  console.log('parts.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
