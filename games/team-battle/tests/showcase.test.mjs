import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createShowcase, getShowcaseLayout, computeCameraDistance } from '../src/ui/showcase.js';

const KINDS = ['soldier', 'hero', 'giant', 'castle'];
const EXPECTED_COUNTS = { giant: 2, hero: 2, soldier: 6, castle: 2 };

try {
  assert.equal(typeof createShowcase, 'function', 'createShowcase phải là hàm');
  assert.equal(typeof getShowcaseLayout, 'function', 'getShowcaseLayout phải là hàm');
  assert.equal(typeof computeCameraDistance, 'function', 'computeCameraDistance phải là hàm');

  const layout = getShowcaseLayout();
  assert.ok(Array.isArray(layout), 'getShowcaseLayout phải trả về mảng');
  assert.equal(layout.length, 12, `phải có đúng 12 phần tử, nhận ${layout.length}`);

  const counts = { soldier: 0, hero: 0, giant: 0, castle: 0 };
  const perTeamKind = [
    { soldier: 0, hero: 0, giant: 0, castle: 0 },
    { soldier: 0, hero: 0, giant: 0, castle: 0 },
  ];

  for (const item of layout) {
    assert.ok(KINDS.includes(item.kind), `loại không hợp lệ: ${item.kind}`);
    assert.ok(item.team === 0 || item.team === 1, `phe không hợp lệ: ${item.team}`);
    assert.ok(Number.isFinite(item.x), 'x phải hữu hạn');
    assert.ok(Math.abs(item.x) <= 4.8, `phải nằm trong vùng nhìn thấy |x| <= 4.8, nhận ${item.x}`);
    assert.ok(Number.isFinite(item.z), 'z phải hữu hạn');
    assert.ok(Number.isFinite(item.ry), 'ry phải hữu hạn');
    assert.ok(Number.isFinite(item.phase), 'phase phải hữu hạn');
    assert.ok(item.scale > 0, `scale phải lớn hơn 0, nhận ${item.scale}`);

    if (item.team === 0) {
      assert.ok(item.x < 0, `phe 0 phải ở bên trái (x<0), nhận ${item.x}`);
      assert.ok(Math.abs(item.ry + Math.PI / 2) < 1e-9, 'phe 0 phải quay mặt sang +x (ry=-π/2)');
    } else {
      assert.ok(item.x > 0, `phe 1 phải ở bên phải (x>0), nhận ${item.x}`);
      assert.ok(Math.abs(item.ry - Math.PI / 2) < 1e-9, 'phe 1 phải quay mặt sang -x (ry=+π/2)');
    }

    counts[item.kind] += 1;
    perTeamKind[item.team][item.kind] += 1;
  }

  for (const kind of KINDS) {
    assert.equal(counts[kind], EXPECTED_COUNTS[kind], `số lượng ${kind} sai: ${counts[kind]}`);
    assert.equal(perTeamKind[0][kind], EXPECTED_COUNTS[kind] / 2, `phe 0 thiếu ${kind}`);
    assert.equal(perTeamKind[1][kind], EXPECTED_COUNTS[kind] / 2, `phe 1 thiếu ${kind}`);
  }

  const soldiers = layout.filter((item) => item.kind === 'soldier');
  for (const soldier of soldiers) {
    assert.ok(
      Math.abs(soldier.x) >= 0.45 && Math.abs(soldier.x) <= 4.8,
      `lính phải trong dải |x| 0.45..4.8, nhận ${soldier.x}`,
    );
    assert.ok(
      soldier.z >= 1.3 && soldier.z <= 2.3,
      `lính phải trong dải z 1.3..2.3, nhận ${soldier.z}`,
    );
  }
  const soldierPhases = new Set(soldiers.map((soldier) => soldier.phase));
  assert.equal(soldierPhases.size, soldiers.length, 'phase các lính phải khác nhau');

  const giants = layout.filter((item) => item.kind === 'giant');
  for (const giant of giants) {
    assert.ok(Math.abs(Math.abs(giant.x) - 2.7) < 1e-9, `x khổng lồ phải là ±2.7, nhận ${giant.x}`);
    assert.ok(Math.abs(giant.z + 0.8) < 1e-9, `z khổng lồ phải là -0.8, nhận ${giant.z}`);
    assert.ok(Math.abs(giant.scale - 2.0) < 1e-9, `scale khổng lồ phải là 2.0, nhận ${giant.scale}`);
  }

  const heroes = layout.filter((item) => item.kind === 'hero');
  for (const hero of heroes) {
    assert.ok(Math.abs(Math.abs(hero.x) - 1.2) < 1e-9, `x tướng phải là ±1.2, nhận ${hero.x}`);
    assert.ok(Math.abs(hero.z - 0.5) < 1e-9, `z tướng phải là 0.5, nhận ${hero.z}`);
    assert.ok(Math.abs(hero.scale - 1.5) < 1e-9, `scale tướng phải là 1.5, nhận ${hero.scale}`);
  }

  const castles = layout.filter((item) => item.kind === 'castle');
  for (const castle of castles) {
    assert.ok(Math.abs(Math.abs(castle.x) - 3.6) < 1e-9, `x lâu đài phải là ±3.6, nhận ${castle.x}`);
    assert.ok(Math.abs(castle.z + 6.5) < 1e-9, `z lâu đài phải là -6.5, nhận ${castle.z}`);
    assert.ok(Math.abs(castle.scale - 1.1) < 1e-9, `scale lâu đài phải là 1.1, nhận ${castle.scale}`);
  }

  for (const team of [0, 1]) {
    const teamSoldiers = soldiers.filter((soldier) => soldier.team === team);
    const giant = giants.find((item) => item.team === team);
    const hero = heroes.find((item) => item.team === team);
    for (const soldier of teamSoldiers) {
      assert.ok(
        !(Math.abs(soldier.x - giant.x) <= 0.5 && soldier.z > giant.z),
        `lính phe ${team} không được che khổng lồ: x=${soldier.x}, z=${soldier.z}`,
      );
      assert.ok(
        !(Math.abs(soldier.x - hero.x) <= 0.4 && soldier.z > hero.z),
        `lính phe ${team} không được che tướng: x=${soldier.x}, z=${soldier.z}`,
      );
    }
  }

  const portraitDistance = computeCameraDistance(0.5625);
  assert.ok(portraitDistance >= 16 && portraitDistance <= 21, `khoảng cách camera dọc phải trong [16, 21], nhận ${portraitDistance}`);
  assert.equal(computeCameraDistance(16 / 9), 9.5, 'khoảng cách camera ngang phải là 9.5');

  // Mô tả phải thuần: sửa bản trả về không ảnh hưởng lần gọi sau.
  layout[0].x = 999;
  assert.notEqual(getShowcaseLayout()[0].x, 999, 'getShowcaseLayout phải trả về bản sao mới');

  // createShowcase không được chạm WebGL khi chưa start; API và resize/stop an toàn.
  const showcase = createShowcase({ width: 540, height: 960 });
  assert.equal(typeof showcase.start, 'function');
  assert.equal(typeof showcase.stop, 'function');
  assert.equal(typeof showcase.resize, 'function');
  assert.doesNotThrow(() => showcase.resize(1080, 1920));
  assert.doesNotThrow(() => showcase.stop());

  const showcaseSource = readFileSync(new URL('../src/ui/showcase.js', import.meta.url), 'utf8');
  assert.ok(showcaseSource.includes('6.5'), 'showcase.js phải đặt camera cao 6.5');
  assert.ok(showcaseSource.includes('0.16'), 'showcase.js phải dùng targetY 1.0 - 0.16 * d');

  console.log('PASS tests/showcase.test.mjs');
} catch (error) {
  console.error('FAIL tests/showcase.test.mjs');
  console.error(error);
  process.exit(1);
}
