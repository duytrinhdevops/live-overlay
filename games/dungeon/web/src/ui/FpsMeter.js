// Đồng hồ FPS + bộ đo khung hình chi tiết (F4 bật/tắt, F6 xuất báo cáo JSON). Chỉ dùng textContent.
// Hiển thị: FPS trung bình, thời gian khung trung bình / chậm nhất trong 2 giây gần nhất,
// số lần khựng (> 50 ms), draw calls, triangles, programs shader, textures, geometries, và JS heap.
const KEY = 'dc3d.fpsMeter';
const WINDOW_SEC = 2;
const HITCH_MS = 50;
const SLOW_FRAME_MS = 25;
const RING_WINDOW_MS = 30000; // giữ 30 giây gần nhất
const SMOOTH_THRESHOLD_MS = 20;
const SMOOTH_REQUIRED_STREAK = 10;
const LATE_PROGRAMS_MAX = 50;     // giới hạn danh sách program biên dịch muộn trong báo cáo
const NEW_GEOMETRY_BURST = 20;    // geometries tăng > 20 trong 1 khung -> sự kiện newGeometry

// Khoá nhận diện program của three.js (WebGLProgram có id tăng dần; dự phòng cacheKey / chính đối tượng)
function programKey(p) {
  if (p && p.id !== undefined) return p.id;
  if (p && p.cacheKey) return p.cacheKey;
  return p;
}

// Đọc công tắc thử nghiệm qua URL (chỉ kích hoạt khi có ?perf=1, mặc định giữ nguyên 100%; từ bước 2.2 merge mặc định = '1', từ bước 2.3 torchShadows mặc định = 'near')
export function parsePerfFlags(search = (typeof window !== 'undefined' && window.location ? window.location.search : ''), defaultMerge = '1') {
  const def = {
    enabled: false,
    bloom: 'full',
    torchShadows: 'near',
    shadowNear: 4,
    shadowFar: 4,
    hudBlur: '1',
    pr: '2',
    merge: String(defaultMerge)
  };
  if (!search) return def;
  let params;
  try {
    params = new URLSearchParams(search);
  } catch (e) {
    return def;
  }
  if (params.get('perf') !== '1') return def;

  const pick = (key, allowed, fallback) => {
    const v = params.get(key);
    return v !== null && allowed.includes(v) ? v : fallback;
  };

  const parseIntParam = (key, fallback) => {
    const v = params.get(key);
    if (v === null || v === '') return fallback;
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  let torchShadows = params.get('torchShadows');
  if (torchShadows === 'near4') {
    torchShadows = 'near';
  } else if (!['all', 'near', '0'].includes(torchShadows)) {
    torchShadows = 'near';
  }

  return {
    enabled: true,
    bloom: pick('bloom', ['full', 'half', '0'], 'full'),
    torchShadows,
    shadowNear: parseIntParam('shadowNear', 4),
    shadowFar: parseIntParam('shadowFar', 4),
    hudBlur: pick('hudBlur', ['1', '0'], '1'),
    pr: pick('pr', ['2', '1'], '2'),
    merge: pick('merge', ['0', '1'], String(defaultMerge))
  };
}

function readHeapMB() {
  if (typeof performance !== 'undefined' && performance.memory && Number.isFinite(performance.memory.usedJSHeapSize)) {
    return +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2);
  }
  return null;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return +sorted[idx].toFixed(2);
}

function formatTimestamp(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '-' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

export class FpsMeter {
  constructor(options = {}) {
    this.samples = []; // ms của từng khung trong cửa sổ WINDOW_SEC (2s cho F4)
    this.sum = 0;
    this.hitches = 0;
    this.lastDraw = 0;
    this.lastRawMs = 0;

    // Bộ ghi chi tiết từng khung & bộ đệm vòng 30s
    this._bootOrigin = typeof performance !== 'undefined' ? performance.now() : 0;
    this._frameStart = 0;
    this._lastMark = 0;
    this._marks = {};
    this._heapBefore = null;
    this._prevGpu = null;
    this._frameEvents = [];
    this._seenProgramIds = null; // Set id program đã thấy; null = chưa có khung đầu (mốc gốc sau prewarm)
    this.latePrograms = [];      // program biên dịch muộn (sau khung đầu), tối đa LATE_PROGRAMS_MAX
    this._smoothStreak = 0;
    this._hasFirstFrame = false;
    this._hasSmoothStable = false;

    this.bootMarks = {};
    this.frameHistory = []; // [{ atMs, frameMs }] trong 30s gần nhất
    this.slowFrames = [];   // các khung > 25 ms trong 30s gần nhất
    this.longTasks = [];    // các longtask > 50 ms trong 30s gần nhất
    this.lastStats = { calls: 0, triangles: 0, programs: 0, textures: 0, geometries: 0, heapMB: null };
    this.game = options.game || null;
    this.readHeap = options.readHeap || readHeapMB;

    this.el = null;
    if (typeof document !== 'undefined' && document.createElement && document.body) {
      this.el = document.createElement('div');
      this.el.id = 'fps-meter';
      this.el.style.cssText = [
        'position:fixed', 'left:12px', 'bottom:12px', 'z-index:9000', 'pointer-events:none',
        'font:12px/1.35 Consolas,monospace', 'color:#e8f6ff', 'background:rgba(10,12,18,.78)',
        'border:1px solid rgba(255,255,255,.12)', 'border-radius:8px', 'padding:6px 9px', 'white-space:pre'
      ].join(';');
      document.body.appendChild(this.el);
    }

    let on = false;
    try {
      if (typeof localStorage !== 'undefined') on = localStorage.getItem(KEY) === '1';
    } catch (e) { /* bỏ qua */ }
    this.setVisible(on);

    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('keydown', (e) => {
        if (e.repeat) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
        if (e.key === 'F4') {
          e.preventDefault();
          this.setVisible(!this.visible);
        } else if (e.key === 'F6') {
          e.preventDefault();
          this.downloadReport();
        }
      });
    }

    // Theo dõi Long Tasks (> 50 ms) nếu trình duyệt hỗ trợ
    this._initLongTaskObserver();
  }

  _initLongTaskObserver() {
    if (typeof PerformanceObserver === 'undefined') return;
    try {
      this._longTaskObserver = new PerformanceObserver((list) => {
        const now = typeof performance !== 'undefined' ? performance.now() : 0;
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            this.longTasks.push({
              atMs: +entry.startTime.toFixed(1),
              durationMs: +entry.duration.toFixed(2),
              name: entry.name || 'longtask'
            });
          }
        }
        this._pruneRing(now);
      });
      this._longTaskObserver.observe({ type: 'longtask', buffered: true });
    } catch (e) {
      // Trình duyệt không hỗ trợ longtask -> bỏ qua an toàn
    }
  }

  attachGame(game) {
    this.game = game;
    if (game) game.fps = this;
  }

  setVisible(v) {
    this.visible = v;
    if (this.el) this.el.style.display = v ? 'block' : 'none';
    if (v) this.hitches = 0;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, v ? '1' : '0');
    } catch (e) { /* bỏ qua */ }
  }

  // Ghi mốc thời gian khởi động (ms)
  markBoot(stage, ms) {
    if (typeof ms === 'number' && Number.isFinite(ms)) {
      this.bootMarks[stage] = +ms.toFixed(2);
    }
  }

  // Ghi sự kiện game diễn ra trong khung hiện tại
  recordEvent(type, detail = '') {
    this._frameEvents.push(detail ? `${type}:${detail}` : String(type));
  }

  // Gọi ở đầu mỗi khung hình (trước các system)
  frameBegin(now = performance.now()) {
    this._frameStart = now;
    this._lastMark = now;
    this._marks = {};
    this._heapBefore = this.readHeap();
  }

  // Ghi thời gian hoàn thành một phần (system / render) trong khung
  mark(name, now = performance.now()) {
    const dt = Math.max(0, now - this._lastMark);
    this._marks[name] = +dt.toFixed(3);
    this._lastMark = now;
  }

  // Gọi ở cuối khung hình kèm renderer.info
  frameEnd(rendererInfo = null, now = performance.now(), overrideFrameMs = null) {
    const workMs = Math.max(0, now - this._frameStart);
    const frameMs = overrideFrameMs !== null ? overrideFrameMs : (this.lastRawMs > 0 ? Math.max(this.lastRawMs, workMs) : workMs);
    const heapAfter = this.readHeap();

    // Đọc thông số GPU từ renderer.info
    const calls = rendererInfo && rendererInfo.render ? (rendererInfo.render.calls || 0) : 0;
    const triangles = rendererInfo && rendererInfo.render ? (rendererInfo.render.triangles || 0) : 0;
    const programs = rendererInfo && Array.isArray(rendererInfo.programs)
      ? rendererInfo.programs.length
      : (rendererInfo && typeof rendererInfo.programsCount === 'number' ? rendererInfo.programsCount : 0);
    const textures = rendererInfo && rendererInfo.memory ? (rendererInfo.memory.textures || 0) : 0;
    const geometries = rendererInfo && rendererInfo.memory ? (rendererInfo.memory.geometries || 0) : 0;

    this.lastStats = { calls, triangles, programs, textures, geometries, heapMB: heapAfter };

    // Mốc khung hình đầu & khung "mượt ổn định" (sau 10 khung liên tiếp < 20 ms)
    if (!this._hasFirstFrame) {
      this._hasFirstFrame = true;
      if (this.bootMarks.firstFrame === undefined) {
        this.bootMarks.firstFrame = +(now - this._bootOrigin).toFixed(2);
      }
    }
    if (!this._hasSmoothStable) {
      if (frameMs < SMOOTH_THRESHOLD_MS) {
        this._smoothStreak++;
        if (this._smoothStreak >= SMOOTH_REQUIRED_STREAK) {
          this._hasSmoothStable = true;
          this.bootMarks.smoothStable = +(now - this._bootOrigin).toFixed(2);
        }
      } else {
        this._smoothStreak = 0;
      }
    }

    // Chênh lệch tài nguyên GPU và JS Heap so với khung trước
    const dPrograms = this._prevGpu ? programs - this._prevGpu.programs : 0;
    const dTextures = this._prevGpu ? textures - this._prevGpu.textures : 0;
    const dGeometries = this._prevGpu ? geometries - this._prevGpu.geometries : 0;
    this._prevGpu = { programs, textures, geometries };

    // Bước 2.8: ghi lại shader program biên dịch muộn (sau khung đầu) và đợt tạo geometry lớn
    this._trackLatePrograms(rendererInfo, now, dPrograms);
    if (dGeometries > NEW_GEOMETRY_BURST) this.recordEvent('newGeometry', `+${dGeometries}`);

    const heapBefore = this._heapBefore;
    const dHeapMB = (heapBefore !== null && heapAfter !== null) ? +(heapAfter - heapBefore).toFixed(2) : null;

    this.frameHistory.push({ atMs: +now.toFixed(1), frameMs: +frameMs.toFixed(2) });

    if (frameMs > SLOW_FRAME_MS) {
      const tags = [];
      if (dHeapMB !== null && dHeapMB < -5) tags.push('gc');
      if (dPrograms > 0) tags.push('shader');
      if (dTextures > 0 || dGeometries > 0) tags.push('upload');

      this.slowFrames.push({
        atMs: +now.toFixed(1),
        frameMs: +frameMs.toFixed(2),
        workMs: +workMs.toFixed(2),
        marks: { ...this._marks },
        gpu: { calls, triangles, programs, textures, geometries },
        delta: { programs: dPrograms, textures: dTextures, geometries: dGeometries },
        heap: { beforeMB: heapBefore, afterMB: heapAfter, deltaMB: dHeapMB },
        tags,
        events: this._frameEvents.splice(0)
      });
    } else {
      this._frameEvents.length = 0;
    }

    this._pruneRing(now);
    this._updateOverlay(now);
  }

  // Khung đầu: ghi nhận toàn bộ program hiện có làm mốc gốc (đã làm nóng trong prewarm).
  // Các khung sau: chỉ duyệt danh sách khi số program tăng, ghi program mới vào latePrograms + sự kiện newProgram.
  _trackLatePrograms(rendererInfo, now, dPrograms) {
    const list = rendererInfo && Array.isArray(rendererInfo.programs) ? rendererInfo.programs : null;
    if (!list) return;
    if (this._seenProgramIds === null) {
      this._seenProgramIds = new Set();
      for (const p of list) this._seenProgramIds.add(programKey(p));
      return;
    }
    if (dPrograms <= 0) return;
    for (const p of list) {
      const key = programKey(p);
      if (this._seenProgramIds.has(key)) continue;
      this._seenProgramIds.add(key);
      const name = (p && p.name) ? String(p.name) : 'unknown';
      const cacheKey = p && p.cacheKey ? String(p.cacheKey).slice(0, 120) : '';
      const floor = this.game && typeof this.game.floor === 'number' ? this.game.floor : null;
      if (this.latePrograms.length < LATE_PROGRAMS_MAX) {
        this.latePrograms.push({ atMs: +now.toFixed(1), name, cacheKey, floor });
      }
      this.recordEvent('newProgram', name);
    }
  }

  _pruneRing(now) {
    const cutoff = now - RING_WINDOW_MS;
    while (this.frameHistory.length > 0 && this.frameHistory[0].atMs < cutoff) {
      this.frameHistory.shift();
    }
    while (this.slowFrames.length > 0 && this.slowFrames[0].atMs < cutoff) {
      this.slowFrames.shift();
    }
    while (this.longTasks.length > 0 && this.longTasks[0].atMs < cutoff) {
      this.longTasks.shift();
    }
  }

  // rawDeltaSec: thời gian thật của khung (chưa kẹp)
  tick(rawDeltaSec) {
    const ms = rawDeltaSec * 1000;
    this.lastRawMs = ms;
    this.samples.push(ms);
    this.sum += ms;
    while (this.sum > WINDOW_SEC * 1000 && this.samples.length > 1) this.sum -= this.samples.shift();
    if (ms > HITCH_MS) this.hitches++;
    if (!this.visible) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    this._updateOverlay(now);
  }

  _updateOverlay(now) {
    if (!this.visible || !this.el || this.samples.length === 0) return;
    if (now - this.lastDraw < 250) return;
    this.lastDraw = now;
    const n = this.samples.length;
    const avg = this.sum / n;
    let max = 0;
    for (const s of this.samples) if (s > max) max = s;
    const st = this.lastStats;
    let txt =
      `FPS ${(1000 / avg).toFixed(0)}\n` +
      `Khung TB ${avg.toFixed(1)} ms | chậm nhất ${max.toFixed(1)} ms\n` +
      `Khựng (>${HITCH_MS} ms): ${this.hitches}   [F4 tắt | F6 báo cáo]\n` +
      `Draw calls: ${st.calls} | Tam giác: ${st.triangles}\n` +
      `Shader: ${st.programs} | Tex: ${st.textures} | Geo: ${st.geometries}`;
    if (st.heapMB !== null && st.heapMB !== undefined) {
      txt += `\nJS Heap: ${st.heapMB.toFixed(1)} MB`;
    }
    this.el.textContent = txt;
    this.el.style.color = max > HITCH_MS ? '#ff8a80' : (avg > 18 ? '#ffd54a' : '#9dffb0');
  }

  _readGpuInfo() {
    const info = { vendor: 'unknown', renderer: 'unknown' };
    try {
      const r = this.game && this.game.renderer;
      if (!r || !r.getContext) return info;
      const gl = r.getContext();
      if (!gl) return info;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) {
        info.vendor = gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || info.vendor;
        info.renderer = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || info.renderer;
      } else {
        info.vendor = gl.getParameter(gl.VENDOR) || info.vendor;
        info.renderer = gl.getParameter(gl.RENDERER) || info.renderer;
      }
    } catch (e) { /* bỏ qua */ }
    return info;
  }

  buildReport(now = (typeof performance !== 'undefined' ? performance.now() : 0)) {
    this._pruneRing(now);
    const durations = this.frameHistory.map((f) => f.frameMs).sort((a, b) => a - b);
    const total = durations.reduce((acc, v) => acc + v, 0);
    const avgMs = durations.length ? +(total / durations.length).toFixed(2) : 0;
    const maxMs = durations.length ? +durations[durations.length - 1].toFixed(2) : 0;
    const hitches50 = this.frameHistory.filter((f) => f.frameMs > HITCH_MS).length;

    const r = this.game && this.game.renderer;
    const domEl = r && r.domElement;
    return {
      createdAt: new Date().toISOString(),
      windowSec: RING_WINDOW_MS / 1000,
      system: {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
        devicePixelRatio: typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1,
        effectivePixelRatio: r && r.getPixelRatio ? r.getPixelRatio() : 1,
        canvasSize: {
          width: domEl ? domEl.width : 0,
          height: domEl ? domEl.height : 0
        },
        gpu: this._readGpuInfo()
      },
      flags: (this.game && this.game.perfFlags) || parsePerfFlags(),
      graphics: (this.game && this.game.graphics) || null,
      bootMarks: { ...this.bootMarks },
      summary30s: {
        frameCount: durations.length,
        avgMs,
        p95Ms: percentile(durations, 95),
        p99Ms: percentile(durations, 99),
        maxMs,
        hitchesOver50ms: hitches50,
        slowFramesOver25ms: this.slowFrames.length,
        gpu: { ...this.lastStats }
      },
      slowFrames: this.slowFrames.slice(),
      longTasks: this.longTasks.slice(),
      latePrograms: this.latePrograms.slice()
    };
  }

  downloadReport() {
    const report = this.buildReport();
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return report;
    }
    try {
      const json = JSON.stringify(report, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `perf-report-${formatTimestamp()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      if (this.game && this.game.hud && this.game.hud.showMessage) {
        this.game.hud.showMessage('📊 Đã xuất file báo cáo hiệu năng (F6)!', 2000);
      }
    } catch (err) {
      console.warn('[Perf] Không tải được báo cáo F6:', err);
    }
    return report;
  }
}
