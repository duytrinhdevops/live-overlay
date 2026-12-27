// Trang cài đặt tương tác TikTok. Mọi dữ liệu người dùng nhập chỉ vào DOM qua textContent / value (không innerHTML).
import {
  EFFECTS, EFFECT_LABEL, MAX_GIFT_RULES, MAX_GIFT_NAME, TROLL_KEYS,
  EVENT_TYPES, EVENT_LABEL, MAX_EVENT_RULES, MAX_LIKE_EVERY,
  sanitizeConfig, loadConfig, saveConfig, cleanChannel
} from '../live/config.js';
import {
  PRESET_NAMES, sanitizeGraphics, loadGraphics, saveGraphics, detectPreset, applyPreset
} from '../core/graphicsSettings.js';

const TROLL_LABEL = {
  darkness: 'Bóng Tối',
  invert: 'Đảo Phím',
  freeze: 'Đóng Băng',
  slow: 'Chậm Chạp',
  meteor: 'Mưa Thiên Thạch',
  bighead: 'Đầu To'
};

const TIER_LABEL = ['Bộ Xương', 'Cung Thủ Xương', 'Bóng Đen', 'Pháp Sư Bóng Tối', 'Golem Đá', 'Rồng Hầm Ngục'];

// Tham số cho từng hiệu ứng: [{ key lưu vào luật, nhãn, mặc định, tối đa }]. "mỗi quà" đổi thành "mỗi lần" ở luật sự kiện
const sec = (def) => ({ key: 'seconds', label: 'Giây mỗi quà', def, max: 600 });
const pct = (def, max) => ({ key: 'amount', label: '% tăng/giảm', def, max });
const PARAMS = {
  heal: [{ key: 'amount', label: 'Năng lượng mỗi quà', def: 15, max: 1000 }],
  shield: [{ key: 'amount', label: 'Số đòn chặn mỗi quà', def: 3, max: 1000 }],
  maxhp_up: [{ key: 'amount', label: 'Năng lượng tối đa mỗi quà', def: 10, max: 1000 }],
  weapon_hammer: [sec(60)],
  weapon_daggers: [sec(60)],
  weapon_bow: [sec(60)],
  weapon_darts: [sec(60)],
  troll_darkness: [sec(10)],
  troll_invert: [sec(8)],
  troll_freeze: [sec(2)],
  troll_slow: [sec(10)],
  troll_bighead: [sec(20)],
  troll_meteor: [{ key: 'amount', label: 'Thiên thạch mỗi quà', def: 6, max: 1000 }],
  buff_damage: [pct(30, 200), sec(20)],
  debuff_damage: [pct(30, 80), sec(15)],
  buff_speed: [pct(30, 150), sec(20)],
  debuff_speed: [pct(30, 80), sec(15)],
  buff_atkspeed: [pct(30, 200), sec(20)],
  debuff_atkspeed: [pct(30, 80), sec(15)]
};

// Đổi hiệu ứng: xoá tham số cũ, điền mặc định của hiệu ứng mới
function setEffect(rule, effect) {
  rule.effect = effect;
  delete rule.amount;
  delete rule.seconds;
  for (const p of PARAMS[effect] || []) rule[p.key] = p.def;
}

function effectSelect(rule) {
  const select = el('select', { 'aria-label': 'Hiệu ứng' });
  for (const eff of EFFECTS) {
    const opt = el('option', { value: eff, text: EFFECT_LABEL[eff] });
    if (eff === rule.effect) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    setEffect(rule, select.value);
    render();
  });
  return select;
}

function numInput(obj, key, label, min, max) {
  const num = el('input', { type: 'number', min, max, step: 1, 'aria-label': label });
  num.value = Number.isFinite(obj[key]) ? String(obj[key]) : '';
  num.addEventListener('input', () => { obj[key] = num.value === '' ? NaN : Number(num.value); });
  return el('div', { class: 'param-item' }, [num, el('small', { text: label })]);
}

// Ô tham số của 1 luật; perEvent = luật follow/share/tim (nhãn "mỗi lần"); extra = ô thêm phía trước
function paramBox(rule, perEvent, extra) {
  const ps = PARAMS[rule.effect];
  const items = extra ? [extra] : [];
  if (ps) {
    for (const p of ps) {
      const label = perEvent ? p.label.replace('mỗi quà', 'mỗi lần') : p.label;
      items.push(numInput(rule, p.key, label, 1, p.max));
    }
  } else {
    items.push(el('small', { text: perEvent ? 'Mỗi lần thả 1 con' : 'Mỗi quà thả 1 con' }));
  }
  return el('div', { class: 'param' }, items);
}

function getStorage() {
  try {
    return window.localStorage;
  } catch (err) {
    return null;
  }
}

const storage = getStorage();
let state = loadConfig(storage);
// Đồ hoạ lưu riêng theo máy (khoá riêng, không nằm trong file xuất/nhập luật quà)
let graphicsState = loadGraphics(storage);

const PRESET_LABEL = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', ultra: 'Rất cao' };

// ---------- Tiện ích DOM ----------
function el(tag, props, children) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k === 'on') {
        for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
      } else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v !== null && v !== undefined) node.setAttribute(k, String(v));
    }
  }
  if (children) for (const c of children) if (c) node.appendChild(c);
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
// Icon stroke đơn giản (dữ liệu tĩnh trong mã, không phải dữ liệu người dùng)
const ICONS = {
  gift: 'M20 12v9H4v-9M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z',
  skull: 'M12 3a8 8 0 0 0-8 8c0 2.5 1 4 3 5v3h10v-3c2-1 3-2.5 3-5a8 8 0 0 0-8-8zM9 12h.01M15 12h.01',
  gauge: 'M12 14l4-4M3.3 17a10 10 0 1 1 17.4 0',
  fire: 'M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-10z',
  vol: 'M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  tv: 'M3 5h18v12H3zM8 21h8M12 17v4',
  plus: 'M12 5v14M5 12h14',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6',
  save: 'M5 3h12l4 4v14H3V3zM7 3v6h8V3M7 21v-7h10v7',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  down: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  up: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  heart: 'M12 21s-7-4.5-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.5-9.5 9-9.5 9z',
  chip: 'M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4'
};

function icon(name) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'ico');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.appendChild(path);
  return svg;
}

function card(iconName, title, hint) {
  const c = el('section', { class: 'card' });
  c.appendChild(el('h2', null, [icon(iconName), el('span', { text: title })]));
  if (hint) c.appendChild(el('p', { class: 'hint', text: hint }));
  return c;
}

let toastTimer = null;
function toast(text, isError) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 2400);
}

// Ô số gắn thẳng vào đối tượng obj[key] (NaN khi để trống; sanitizeConfig sẽ điền mặc định)
function numberField(label, obj, key, { min, max, step = 1, hint } = {}) {
  const input = el('input', { type: 'number', min, max, step, id: 'f-' + key });
  input.value = Number.isFinite(obj[key]) ? String(obj[key]) : '';
  input.addEventListener('input', () => {
    obj[key] = input.value === '' ? NaN : Number(input.value);
  });
  const children = [el('label', { for: 'f-' + key, text: label }), input];
  if (hint) children.push(el('small', { class: 'lab', text: hint }));
  return el('div', { class: 'field' }, children);
}

function switchField(label, obj, key) {
  const input = el('input', { type: 'checkbox' });
  input.checked = !!obj[key];
  input.addEventListener('change', () => { obj[key] = input.checked; });
  return el('label', { class: 'switch' }, [input, el('span', { class: 'track' }), el('span', { text: label })]);
}

// Ô chọn gắn vào obj[key]; giá trị số được parse lại bằng Number. options: [[giá trị, nhãn], ...]
function selectField(label, obj, key, options, onChange) {
  const select = el('select', { id: 'g-' + key });
  for (const [val, text] of options) {
    const opt = el('option', { value: String(val), text });
    if (obj[key] === val) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    const isNum = typeof options[0][0] === 'number';
    obj[key] = isNum ? Number(select.value) : select.value;
    if (onChange) onChange();
  });
  return el('div', { class: 'field' }, [el('label', { for: 'g-' + key, text: label }), select]);
}

// ---------- Các khối ----------
function buildGraphics() {
  const c = card('chip', 'Đồ hoạ & hiệu năng', 'Lưu riêng trên máy này. Máy yếu chọn Thấp/Trung bình; stream kèm OBS nên giới hạn 60 FPS.');
  const g = graphicsState;
  const refreshPreset = () => {
    g.preset = detectPreset(g);
    render();
  };

  const seg = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Mức đồ hoạ' });
  for (const name of PRESET_NAMES) {
    seg.appendChild(el('button', {
      type: 'button',
      class: 'seg-btn' + (g.preset === name ? ' active' : ''),
      text: PRESET_LABEL[name],
      'aria-pressed': g.preset === name ? 'true' : 'false',
      on: {
        click: () => {
          graphicsState = applyPreset(name);
          render();
        }
      }
    }));
  }
  c.appendChild(el('div', { class: 'seg-row' }, [
    seg,
    g.preset === 'custom' ? el('span', { class: 'seg-custom', text: 'Tuỳ chỉnh' }) : null
  ]));

  const grid = el('div', { class: 'grid', style: 'margin-top:12px' });
  grid.appendChild(selectField('Độ phân giải dựng hình', g, 'renderScale',
    [[0.75, '75%'], [1, '100%'], [1.5, '150%'], [2, 'Tối đa (200%)']], refreshPreset));
  grid.appendChild(selectField('Hào quang (bloom)', g, 'bloom',
    [['off', 'Tắt'], ['half', 'Nửa'], ['full', 'Đầy đủ']], refreshPreset));
  grid.appendChild(selectField('Bóng đuốc', g, 'torchShadows',
    [[0, 'Tắt (cần tải lại)'], [2, '2 đuốc gần'], [4, '4 đuốc gần'], [6, '6 đuốc gần'], [12, 'Tất cả 12']], refreshPreset));
  grid.appendChild(selectField('Làm mới bóng đuốc xa', g, 'farShadowRefresh',
    [[0, 'Không'], [8, 'Chậm (8 khung)'], [4, 'Thường (4 khung)']], refreshPreset));
  grid.appendChild(selectField('Giới hạn FPS', g, 'fpsCap',
    [[0, 'Không giới hạn'], [60, '60'], [30, '30']], refreshPreset));
  c.appendChild(grid);

  const box = el('div', { class: 'switches', style: 'margin-top:12px' });
  const sw1 = switchField('Nhân vật đổ bóng', g, 'enemyShadows');
  const sw2 = switchField('Kính mờ HUD', g, 'hudBlur');
  for (const sw of [sw1, sw2]) {
    sw.querySelector('input').addEventListener('change', refreshPreset);
    box.appendChild(sw);
  }
  c.appendChild(box);
  return c;
}

function buildRules() {
  const c = card('gift', 'Luật quà', 'Gán tên quà TikTok với hiệu ứng. Tên quà không phân biệt hoa thường. Quà không có luật sẽ thả nhân vật theo bậc xu bên dưới.');
  const list = el('div', { class: 'rules' });
  list.appendChild(el('div', { class: 'rule-head' }, [
    el('span', { text: 'Tên quà' }), el('span', { text: 'Hiệu ứng' }), el('span', { text: 'Số lượng' }), el('span')
  ]));

  state.giftRules.forEach((rule, idx) => {
    const name = el('input', { type: 'text', maxlength: MAX_GIFT_NAME, placeholder: 'Tên quà, ví dụ Rose', 'aria-label': 'Tên quà' });
    name.value = rule.giftName || '';
    name.addEventListener('input', () => { rule.giftName = name.value; });

    const select = effectSelect(rule);
    const param = paramBox(rule, false);

    const del = el('button', {
      type: 'button', class: 'btn danger icon-only', title: 'Xoá luật này', 'aria-label': 'Xoá luật',
      on: { click: () => { state.giftRules.splice(idx, 1); render(); } }
    }, [icon('trash')]);

    list.appendChild(el('div', { class: 'rule-row' }, [name, select, param, del]));
  });
  c.appendChild(list);

  const add = el('button', {
    type: 'button', class: 'btn',
    on: {
      click: () => {
        if (state.giftRules.length >= MAX_GIFT_RULES) {
          toast(`Tối đa ${MAX_GIFT_RULES} luật quà`, true);
          return;
        }
        const rule = { giftName: '' };
        setEffect(rule, 'heal');
        state.giftRules.push(rule);
        render();
        const inputs = document.querySelectorAll('.rule-row input[type="text"]');
        if (inputs.length) inputs[inputs.length - 1].focus();
      }
    }
  }, [icon('plus'), el('span', { text: 'Thêm luật' })]);
  c.appendChild(el('div', { class: 'rules-foot' }, [
    add,
    el('span', { text: `${state.giftRules.length} / ${MAX_GIFT_RULES} luật` })
  ]));
  return c;
}

function buildEventRules() {
  const c = card('heart', 'Luật follow, share, thả tim', 'Follow và chia sẻ: mỗi lần kích hoạt luật 1 lần. Thả tim: cộng dồn tim của mọi người, đủ "Mỗi N tim" thì kích hoạt (1 lượt tối đa 5 lần). Nộ vẫn được nạp như cũ.');
  const list = el('div', { class: 'rules' });
  list.appendChild(el('div', { class: 'rule-head' }, [
    el('span', { text: 'Sự kiện' }), el('span', { text: 'Hiệu ứng' }), el('span', { text: 'Thông số' }), el('span')
  ]));

  state.eventRules.forEach((rule, idx) => {
    const evSel = el('select', { 'aria-label': 'Sự kiện' });
    for (const t of EVENT_TYPES) {
      const opt = el('option', { value: t, text: EVENT_LABEL[t] });
      if (t === rule.event) opt.selected = true;
      evSel.appendChild(opt);
    }
    evSel.addEventListener('change', () => {
      rule.event = evSel.value;
      if (rule.event === 'like') { if (!Number.isFinite(rule.every)) rule.every = 100; } else delete rule.every;
      render();
    });
    const extra = rule.event === 'like' ? numInput(rule, 'every', 'Mỗi N tim', 1, MAX_LIKE_EVERY) : null;
    const del = el('button', {
      type: 'button', class: 'btn danger icon-only', title: 'Xoá luật này', 'aria-label': 'Xoá luật',
      on: { click: () => { state.eventRules.splice(idx, 1); render(); } }
    }, [icon('trash')]);
    list.appendChild(el('div', { class: 'rule-row' }, [evSel, effectSelect(rule), paramBox(rule, true, extra), del]));
  });
  c.appendChild(list);

  const add = el('button', {
    type: 'button', class: 'btn',
    on: {
      click: () => {
        if (state.eventRules.length >= MAX_EVENT_RULES) {
          toast(`Tối đa ${MAX_EVENT_RULES} luật sự kiện`, true);
          return;
        }
        const rule = { event: 'like', every: 100 };
        setEffect(rule, 'buff_atkspeed');
        state.eventRules.push(rule);
        render();
      }
    }
  }, [icon('plus'), el('span', { text: 'Thêm luật' })]);
  c.appendChild(el('div', { class: 'rules-foot' }, [
    add,
    el('span', { text: `${state.eventRules.length} / ${MAX_EVENT_RULES} luật` })
  ]));
  return c;
}

function buildTiers() {
  const c = card('skull', 'Bậc nhân vật theo xu', 'Quà không có luật: xu MỖI quà dưới mốc đầu tiên thả Slime; từ mốc nào thì thả nhân vật đó. Các mốc phải tăng dần.');
  const grid = el('div', { class: 'grid' });
  TIER_LABEL.forEach((name, i) => {
    const input = el('input', { type: 'number', min: 2, max: 100000, step: 1, id: 'tier-' + i });
    input.value = Number.isFinite(state.tiers[i]) ? String(state.tiers[i]) : '';
    input.addEventListener('input', () => {
      state.tiers[i] = input.value === '' ? NaN : Number(input.value);
      input.classList.remove('invalid');
    });
    grid.appendChild(el('div', { class: 'field' }, [el('label', { for: 'tier-' + i, text: `${name} từ (xu)` }), input]));
  });
  c.appendChild(grid);
  return c;
}

function buildLimits() {
  const c = card('gauge', 'Độ khó và giới hạn');
  const grid = el('div', { class: 'grid' });
  grid.appendChild(numberField('Độ khó (nhân năng lượng nhân vật người xem)', state, 'difficulty', { min: 0.5, max: 2, step: 0.05, hint: '0.5 – 2.0' }));
  grid.appendChild(numberField('Ngân sách nhân vật trên màn', state, 'budget', { min: 20, max: 150, hint: '20 – 150' }));
  grid.appendChild(numberField('Hàng đợi tối đa', state, 'maxQueue', { min: 50, max: 500, hint: '50 – 500' }));
  grid.appendChild(numberField('Thanh Nộ tối đa', state, 'rageMax', { min: 100, max: 2000, hint: '100 – 2000' }));
  grid.appendChild(numberField('Nạp năng lượng đầy đủ / 10 giây', state, 'healCapPer10s', { min: 50, max: 500, hint: 'Quá mức này chỉ hồi 50%' }));
  c.appendChild(grid);
  return c;
}

function buildTrolls() {
  const c = card('fire', 'Bật / tắt từng troll', 'Troll bị tắt vẫn hiện trên bảng tin kèm "(đã tắt)" nhưng không tác động lên nhà thám hiểm.');
  const box = el('div', { class: 'switches' });
  for (const k of TROLL_KEYS) box.appendChild(switchField(TROLL_LABEL[k], state.trolls, k));
  c.appendChild(box);
  return c;
}

function buildVolume() {
  const c = card('vol', 'Âm lượng');
  const range = el('input', { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': 'Âm lượng' });
  const val = el('span', { class: 'vol-val' });
  const show = () => { val.textContent = Math.round((Number.isFinite(state.volume) ? state.volume : 0) * 100) + '%'; };
  range.value = String(Number.isFinite(state.volume) ? state.volume : 0.8);
  range.addEventListener('input', () => { state.volume = Number(range.value); show(); });
  show();
  c.appendChild(el('div', { class: 'vol' }, [range, val]));
  return c;
}

function render() {
  const page = document.getElementById('page');
  page.textContent = '';
  page.appendChild(buildGraphics());
  page.appendChild(buildRules());
  page.appendChild(buildEventRules());
  page.appendChild(buildTiers());
  page.appendChild(buildLimits());
  page.appendChild(buildTrolls());
  page.appendChild(buildVolume());
  page.appendChild(buildObs());
}

// ---------- Hành động ----------
function tiersValid() {
  const t = state.tiers.map(Number);
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i]) || t[i] < 2 || t[i] > 100000) return false;
    if (i > 0 && t[i] <= t[i - 1]) return false;
  }
  return true;
}

function doSave() {
  if (!tiersValid()) {
    document.querySelectorAll('[id^="tier-"]').forEach((i) => i.classList.add('invalid'));
    toast('Mốc xu phải là số từ 2 trở lên và tăng dần', true);
    return;
  }
  const clean = sanitizeConfig(state);
  if (!saveConfig(storage, clean)) {
    toast('Không lưu được: trình duyệt đang chặn lưu trữ', true);
    return;
  }
  const cleanGraphics = sanitizeGraphics(graphicsState);
  if (!saveGraphics(storage, cleanGraphics)) {
    toast('Không lưu được cài đặt đồ hoạ: trình duyệt đang chặn lưu trữ', true);
    return;
  }
  state = clean;
  graphicsState = cleanGraphics;
  render();
  toast('Đã lưu');
}

function doReset() {
  if (!window.confirm('Khôi phục toàn bộ cài đặt về mặc định? Các luật quà bạn đã sửa sẽ bị mất.')) return;
  state = sanitizeConfig(null);
  graphicsState = applyPreset('high');
  const ok = saveConfig(storage, state) && saveGraphics(storage, graphicsState);
  render();
  toast(ok ? 'Đã khôi phục mặc định' : 'Đã khôi phục nhưng không lưu được vào trình duyệt', !ok);
}

function doExport() {
  try {
    const text = JSON.stringify(sanitizeConfig(state), null, 2);
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'dungeon-crawler-cai-dat.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Đã xuất file JSON');
  } catch (err) {
    toast('Không xuất được file', true);
  }
}

function doImport(file) {
  if (!file) return;
  if (file.size > 512 * 1024) {
    toast('File quá lớn (tối đa 512 KB)', true);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const raw = JSON.parse(String(reader.result));
      state = sanitizeConfig(raw);
      render();
      toast('Đã nhập cấu hình. Bấm Lưu để áp dụng vào overlay');
    } catch (err) {
      toast('File JSON không hợp lệ', true);
    }
  };
  reader.onerror = () => toast('Không đọc được file', true);
  reader.readAsText(file);
}

function buildActions() {
  const box = document.getElementById('actions');
  const fileInput = document.getElementById('file-import');
  fileInput.addEventListener('change', () => {
    doImport(fileInput.files && fileInput.files[0]);
    fileInput.value = '';
  });
  const mk = (cls, ico, text, fn) => el('button', { type: 'button', class: 'btn ' + cls, on: { click: fn } }, [icon(ico), el('span', { text })]);
  box.appendChild(mk('', 'down', 'Xuất JSON', doExport));
  box.appendChild(mk('', 'up', 'Nhập JSON', () => fileInput.click()));
  box.appendChild(mk('danger', 'reset', 'Khôi phục mặc định', doReset));
  box.appendChild(mk('primary', 'save', 'Lưu', doSave));
}

buildActions();
render();
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.parent.postMessage({ dt: 'escape' }, '*');
});
