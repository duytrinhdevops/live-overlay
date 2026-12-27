import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createBuilder } from '../src/render/models/builder.js';

function close(a, b, epsilon = 1e-5) {
  return Math.abs(a - b) <= epsilon;
}

function colorAt(geometry, vertex) {
  const attr = geometry.getAttribute('color');
  return [attr.getX(vertex), attr.getY(vertex), attr.getZ(vertex)];
}

function assertColor(geometry, start, end, expected) {
  for (let i = start; i < end; i++) {
    const actual = colorAt(geometry, i);
    assert.ok(close(actual[0], expected.r), `R sai tại đỉnh ${i}`);
    assert.ok(close(actual[1], expected.g), `G sai tại đỉnh ${i}`);
    assert.ok(close(actual[2], expected.b), `B sai tại đỉnh ${i}`);
  }
}

function assertPart(geometry, start, end, expected) {
  const attr = geometry.getAttribute('aPart');
  for (let i = start; i < end; i++) {
    assert.equal(attr.getX(i), expected, `aPart sai tại đỉnh ${i}`);
  }
}

try {
  // Hộp low-poly tạo 12 tam giác, tức 36 đỉnh sau khi bỏ index.
  {
    const builder = createBuilder();
    builder.box(2, 3, 4, 0, 0, 0, '#ff0000');
    const geometry = builder.build();
    assert.ok(geometry instanceof THREE.BufferGeometry);
    assert.equal(geometry.index, null);
    assert.equal(geometry.getAttribute('position').count, 36);
    assert.equal(geometry.getAttribute('normal').count, 36);
    assert.equal(geometry.getAttribute('color').count, 36);
    assert.equal(geometry.getAttribute('aPart').count, 36);
    assert.equal(geometry.getAttribute('aPart').itemSize, 1);
    assert.deepEqual(Object.keys(geometry.attributes).sort(), ['aPart', 'color', 'normal', 'position']);
    assertPart(geometry, 0, 36, 0);
  }

  // part(id) gán aPart đúng vùng đỉnh và trả builder để nối chuỗi.
  {
    const builder = createBuilder();
    assert.equal(builder.part(1), builder);
    builder.box(1, 1, 1, -2, 0, 0, '#ff0000');
    builder.part(2).box(1, 1, 1, 2, 0, 0, '#0000ff');
    const geometry = builder.build();
    const parts = geometry.getAttribute('aPart');
    assert.equal(geometry.getAttribute('position').count, 72);
    assert.ok(parts.array instanceof Float32Array);
    assert.equal(parts.itemSize, 1);
    assertPart(geometry, 0, 36, 1);
    assertPart(geometry, 36, 72, 2);
  }

  // part(id) giữ hiệu lực cho mọi hình sau đó cho tới khi đổi part hoặc build().
  {
    const builder = createBuilder();
    builder.part(3);
    builder.box(1, 1, 1, -2, 0, 0, '#ff0000');
    builder.cyl(1, 1, 2, 6, 0, 0, 0, '#00ff00');
    builder.part(1);
    builder.sphere(1, 0, 2, 0, '#0000ff');
    const geometry = builder.build();
    assert.equal(geometry.getAttribute('position').count, 528);
    assertPart(geometry, 0, 36, 3);
    assertPart(geometry, 36, 108, 3);
    assertPart(geometry, 108, 528, 1);

    builder.box(1, 1, 1, 0, 0, 0, '#ffffff');
    const next = builder.build();
    assert.equal(next.getAttribute('position').count, 36);
    assertPart(next, 0, 36, 0);
  }

  // Trộn hình không gọi part() với hình gọi part() vẫn gộp được; hình đầu mặc định 0.
  {
    const builder = createBuilder();
    builder.box(1, 1, 1, 0, 0, 0, '#ff0000');
    builder.part(4).box(1, 1, 1, 0, 1, 0, '#00ff00');
    const geometry = builder.build();
    assert.equal(geometry.getAttribute('position').count, 72);
    assertPart(geometry, 0, 36, 0);
    assertPart(geometry, 36, 72, 4);
  }

  // Hai hình khác màu phải giữ đúng màu trên vùng đỉnh của mình.
  {
    const builder = createBuilder();
    builder.box(1, 1, 1, -2, 0, 0, '#ff0000');
    builder.box(1, 1, 1, 2, 0, 0, '#0000ff');
    const geometry = builder.build();
    assert.equal(geometry.getAttribute('position').count, 72);
    assertColor(geometry, 0, 36, new THREE.Color('#ff0000'));
    assertColor(geometry, 36, 72, new THREE.Color('#0000ff'));
  }

  // Màu xám được chuyển sang không gian tuyến tính qua THREE.Color.
  {
    const builder = createBuilder();
    builder.box(1, 1, 1, 0, 0, 0, '#808080');
    const geometry = builder.build();
    const linear = new THREE.Color('#808080');
    assert.ok(close(linear.r, 0.2158605, 1e-6));
    assertColor(geometry, 0, 36, linear);
  }

  // rotY xoay quanh tâm, đổi kích thước bounding box theo trục X/Z.
  {
    const builder = createBuilder();
    builder.box(2, 2, 4, 0, 0, 0, '#ffffff', Math.PI / 2);
    const geometry = builder.build();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    assert.ok(close(box.max.x - box.min.x, 4));
    assert.ok(close(box.max.y - box.min.y, 2));
    assert.ok(close(box.max.z - box.min.z, 2));
  }

  // sy co cầu theo trục Y, chiều cao còn một nửa.
  {
    const builder = createBuilder();
    builder.sphere(2, 1, 2, 3, '#00ff00', 0.5);
    const geometry = builder.build();
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    const widthX = box.max.x - box.min.x;
    const heightY = box.max.y - box.min.y;
    assert.ok(close(box.max.x, 3));
    assert.ok(close(box.min.x, -1));
    assert.ok(close(box.max.y, 3));
    assert.ok(close(box.min.y, 1));
    assert.ok(close(heightY, widthX * 0.5));
  }

  // build() reset builder; hai lần liên tiếp độc lập và dùng lại được.
  {
    const builder = createBuilder();
    builder.part(5).box(1, 1, 1, 0, 0, 0, '#ff0000');
    const first = builder.build();
    builder.box(1, 1, 1, 0, 0, 0, '#0000ff');
    const second = builder.build();
    assert.equal(first.getAttribute('position').count, 36);
    assert.equal(second.getAttribute('position').count, 36);
    assert.notEqual(first.getAttribute('position').array, second.getAttribute('position').array);
    assertColor(first, 0, 36, new THREE.Color('#ff0000'));
    assertColor(second, 0, 36, new THREE.Color('#0000ff'));
    assertPart(first, 0, 36, 5);
    assertPart(second, 0, 36, 0);
  }

  // Gọi part() không tham số đặt lại mặc định 0.
  {
    const builder = createBuilder();
    builder.part(8);
    builder.part();
    builder.box(1, 1, 1, 0, 0, 0, '#ffffff');
    const geometry = builder.build();
    assertPart(geometry, 0, 36, 0);
  }

  // Builder rỗng build() không ném và trả geometry rỗng hợp lệ.
  {
    const builder = createBuilder();
    builder.part(9);
    const geometry = builder.build();
    assert.ok(geometry instanceof THREE.BufferGeometry);
    assert.equal(geometry.getAttribute('position').count, 0);
    assert.equal(geometry.getAttribute('normal').count, 0);
    assert.equal(geometry.getAttribute('color').count, 0);
    assert.equal(geometry.getAttribute('aPart').count, 0);
    assert.equal(geometry.getAttribute('aPart').itemSize, 1);
    assert.deepEqual(Object.keys(geometry.attributes).sort(), ['aPart', 'color', 'normal', 'position']);

    // Nhánh rỗng cũng reset part, hình kế tiếp không gọi part() có aPart 0.
    builder.box(1, 1, 1, 0, 0, 0, '#ffffff');
    const next = builder.build();
    assertPart(next, 0, 36, 0);
  }

  // Các hàm dựng còn lại vẫn tạo geometry hợp lệ và gộp chung được.
  {
    const builder = createBuilder();
    builder.part(6);
    builder.cyl(1, 1, 2, 6, 0, 1, 0, '#808080');
    builder.cone(1, 2, 6, 0, 4, 0, '#808080');
    builder.octa(1, 0, 6, 0, '#808080');
    builder.torus(1, 0.25, 0, 8, 0, '#808080', Math.PI / 2);
    const geometry = builder.build();
    assert.ok(geometry.getAttribute('position').count > 0);
    assert.equal(geometry.getAttribute('normal').count, geometry.getAttribute('position').count);
    assert.equal(geometry.getAttribute('color').count, geometry.getAttribute('position').count);
    assert.equal(geometry.getAttribute('aPart').count, geometry.getAttribute('position').count);
    assertPart(geometry, 0, geometry.getAttribute('position').count, 6);
  }

  // add() áp matrix và chuyển màu số hợp lệ.
  {
    const builder = createBuilder();
    const box = new THREE.BoxGeometry(2, 2, 2);
    const matrix = new THREE.Matrix4().makeTranslation(5, 6, 7);
    builder.add(box, 0xff0000, matrix);
    const geometry = builder.build();
    geometry.computeBoundingBox();
    assert.ok(close(geometry.boundingBox.min.x, 4));
    assert.ok(close(geometry.boundingBox.max.x, 6));
    assert.ok(close(geometry.boundingBox.min.y, 5));
    assert.ok(close(geometry.boundingBox.max.y, 7));
    assert.ok(close(geometry.boundingBox.min.z, 6));
    assert.ok(close(geometry.boundingBox.max.z, 8));
    assertColor(geometry, 0, 36, new THREE.Color(0xff0000));
    assertPart(geometry, 0, 36, 0);
  }

  // add() nhận partId thứ tư; bỏ qua thì dùng part hiện tại.
  {
    const builder = createBuilder();
    builder.part(7);
    builder.add(new THREE.BoxGeometry(1, 1, 1), '#ff0000');
    builder.add(new THREE.BoxGeometry(1, 1, 1), '#00ff00', null, 9);
    // Hình thứ ba không truyền partId vẫn dùng part hiện tại 7.
    builder.add(new THREE.BoxGeometry(1, 1, 1), '#0000ff');
    const geometry = builder.build();
    assert.equal(geometry.getAttribute('position').count, 108);
    assertPart(geometry, 0, 36, 7);
    assertPart(geometry, 36, 72, 9);
    assertPart(geometry, 72, 108, 7);
  }

  console.log('builder: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
