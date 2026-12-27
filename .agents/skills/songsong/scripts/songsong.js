#!/usr/bin/env node
// Điều phối dây chuyền song song (Codex: lệnh `run`; subagent Claude: `start` + `done`): mỗi task một git worktree, gộp vào một worktree tổng hợp để User test.
// Chạy từ repo chính. Trạng thái nằm ở .bangiao/songsong/<run>/ (gitignored). Xem ../SKILL.md.
// Mã thoát: 0 ok | 1 lỗi Codex / gate FAIL | 2 timeout | 3 9router down | 4 sai tham số / sai trạng thái
//           5 đã đủ số task chạy song song | 6 merge conflict
'use strict';
const fs = require('fs');
const path = require('path');
const net = require('net');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

const WIN = process.platform === 'win32';

class Fail extends Error { constructor(msg, code = 4) { super(msg); this.code = code; } }
const die = (msg, code) => { throw new Fail(msg, code); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- tham số ----------
const argv = process.argv.slice(2);
const cmd = argv.shift();
const BOOL = new Set(['allow-dirty', 'allow-baseline-fail', 'discard', 'keep-data', 'remove']);
const opt = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) { pos.push(a); continue; }
  const k = a.slice(2);
  if (BOOL.has(k)) opt[k] = true;
  else (opt[k] = opt[k] || []).push(argv[++i]);
}
const one = k => (opt[k] ? opt[k][opt[k].length - 1] : undefined);

// ---------- git ----------
function sh(cwd, file, args, extra = {}) {
  return spawnSync(file, args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...extra });
}
function git(cwd, ...args) {
  const r = sh(cwd, 'git', ['-c', 'core.quotepath=false', ...args]);
  if (r.status !== 0) die(`git ${args.join(' ')} lỗi: ${(r.stderr || r.stdout || '').trim()}`, 1);
  return r.stdout.trim();
}
const gitTry = (cwd, ...args) => sh(cwd, 'git', ['-c', 'core.quotepath=false', ...args]);

const top = git(process.cwd(), 'rev-parse', '--show-toplevel');
const REPO = path.resolve(top, git(top, 'rev-parse', '--git-common-dir'), '..');
if (path.resolve(top) !== REPO) die('Hãy chạy từ repo chính, không chạy từ trong worktree.');
const STORE = path.join(REPO, '.bangiao', 'songsong');
const CURRENT = path.join(STORE, 'current');

// ---------- trạng thái ----------
const readJson = f => JSON.parse(fs.readFileSync(f, 'utf8'));
function writeJson(f, data) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f + '.tmp', JSON.stringify(data, null, 2));
  fs.renameSync(f + '.tmp', f);
}
const alive = pid => { if (!pid) return false; try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

function loadRun() {
  const id = one('run') || (fs.existsSync(CURRENT) && fs.readFileSync(CURRENT, 'utf8').trim());
  if (!id) die('Chưa có run nào. Chạy `init <plan.json>` trước.');
  const dir = path.join(STORE, id);
  return readJson(path.join(dir, 'run.json'));
}
const runDir = run => path.join(STORE, run.id);
const taskFile = (run, id) => path.join(runDir(run), 'state', id + '.json');
const loadTask = (run, id) => {
  const spec = run.tasks.find(t => t.id === id) || die(`Không có task "${id}" trong plan.`);
  const st = fs.existsSync(taskFile(run, id)) ? readJson(taskFile(run, id)) : { status: 'pending', rounds: 0 };
  return { spec, st };
};
const saveTask = (run, id, st) => writeJson(taskFile(run, id), st);
const effective = st => (st.status === 'running' && !alive(st.pid) ? 'interrupted' : st.status);
// 'running' = Codex do script này chạy (theo dõi bằng PID); 'working' = subagent Claude đang giữ worktree (chờ `done`).
const busy = st => ['running', 'working'].includes(effective(st));

// Khoá liên tiến trình (mkdir là nguyên tử). Khoá của tiến trình đã chết được thu hồi.
async function withLock(run, name, fn) {
  const lock = path.join(runDir(run), name + '.lock');
  const deadline = Date.now() + 20 * 60000;
  for (;;) {
    try { fs.mkdirSync(lock); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let owner = 0;
      try { owner = Number(fs.readFileSync(path.join(lock, 'pid'), 'utf8')); } catch (_) { /* đang ghi */ }
      if (owner && !alive(owner)) fs.rmSync(lock, { recursive: true, force: true });
      else if (Date.now() > deadline) die(`Chờ khoá ${name} quá lâu: ${lock}`, 2);
      else await sleep(500);
    }
  }
  fs.writeFileSync(path.join(lock, 'pid'), String(process.pid));
  try { return await fn(); } finally { fs.rmSync(lock, { recursive: true, force: true }); }
}

// ---------- tiến trình ----------
function killTree(pid) {
  if (!alive(pid)) return;
  if (WIN) { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F']); return; }
  try { process.kill(-pid, 'SIGTERM'); } catch (_) { try { process.kill(pid, 'SIGTERM'); } catch (__) { /* đã thoát */ } }
}
const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.on('error', reject);
  s.listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const portBusy = port => new Promise(resolve => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});
const httpUp = port => new Promise(resolve => {
  const req = http.get({ host: 'localhost', port, path: '/', timeout: 2000 }, res => { res.resume(); resolve(true); });
  req.on('error', () => resolve(false));
  req.on('timeout', () => { req.destroy(); resolve(false); });
});

async function startServer(wt, port, logFile, detach) {
  const fd = fs.openSync(logFile, 'w');
  const child = spawn(process.execPath, ['apps/web/server.js'], {
    cwd: wt, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', fd, fd], detached: !WIN || detach,
  });
  fs.closeSync(fd);
  let exited = false;
  child.on('exit', () => { exited = true; });
  for (let i = 0; i < 120 && !exited; i++) {
    if (await httpUp(port)) { if (exited) break; if (detach) child.unref(); return child; }
    await sleep(500);
  }
  killTree(child.pid);
  die(`Server không lên được ở cổng ${port}. Xem ${logFile}`, 1);
}

function prepare(wt, refresh) {
  const script = path.join(REPO, '.agents', 'scripts', 'worktree_prepare.js');
  if (!fs.existsSync(script)) return;
  const r = sh(wt, process.execPath, [script, ...(refresh ? ['--refresh'] : []), wt]);
  if (r.status !== 0) die('worktree_prepare lỗi: ' + (r.stderr || r.stdout).trim(), 1);
}

// Gỡ link node_modules TRƯỚC khi xoá worktree để git (nhất là trên Windows) không đi theo junction vào repo chính.
function removeWorktree(wt) {
  if (!wt || !fs.existsSync(wt)) { gitTry(REPO, 'worktree', 'prune'); return; }
  const rel = path.relative(path.join(REPO, '.worktrees'), wt);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) die('Từ chối xoá thư mục ngoài .worktrees: ' + wt);
  const nm = path.join(wt, 'node_modules');
  try { if (fs.lstatSync(nm).isSymbolicLink()) fs.unlinkSync(nm); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  git(REPO, 'worktree', 'remove', '--force', wt);
}

// ---------- phạm vi & gate ----------
const inScope = (file, allow) => allow.some(a => (a.endsWith('/') ? file.startsWith(a) : file === a));

function changedFiles(wt, base) {
  const tracked = git(wt, 'diff', '--name-only', '--no-renames', base).split('\n');
  const untracked = git(wt, 'ls-files', '--others', '--exclude-standard').split('\n');
  return [...new Set([...tracked, ...untracked])].filter(f => f && f !== 'node_modules').sort();
}

function fingerprint(wt, base) {
  const crypto = require('crypto');
  const h = crypto.createHash('sha1');
  for (const f of changedFiles(wt, base)) {
    h.update(f + '\0');
    const p = path.join(wt, f);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) h.update(fs.readFileSync(p));
    h.update('\0');
  }
  return h.digest('hex');
}

const failNames = out => [...new Set(out.split('\n').filter(l => l.includes('[FAIL]'))
  .map(l => l.replace(/^.*\[FAIL\]\s*/, '').replace(/\s*\(.*$/, '').trim()))];

// Test hard-code cổng 3000 (server chính của User) → chuyển sang server riêng của worktree này.
function writeShim(dir) {
  const shim = path.join(dir, 'port-shim.cjs');
  fs.writeFileSync(shim, `'use strict';
const to = Number(process.env.SONGSONG_PORT);
const fix = a => {
  if (typeof a === 'string') return a.replace(/(localhost|127\\.0\\.0\\.1):3000(?!\\d)/, '$1:' + to);
  if (a instanceof URL) return new URL(fix(a.href));
  if (a && Number(a.port) === 3000) return { ...a, port: to };
  return a;
};
for (const mod of [require('http'), require('net')]) {
  for (const name of mod.request ? ['request', 'get'] : ['connect', 'createConnection']) {
    const orig = mod[name];
    mod[name] = function (first, ...rest) {
      if (typeof first === 'number' && first === 3000) first = to;
      return orig.call(this, fix(first), ...rest);
    };
  }
}
if (global.fetch) { const f = global.fetch; global.fetch = (u, o) => f(fix(u), o); }
`);
  return shim;
}

// Subagent Claude không bị sandbox và khởi động ở repo chính → ghi nhận trạng thái các file của task trong repo chính.
function mainSnapshot(allow) {
  const h = require('crypto').createHash('sha1');
  h.update(git(REPO, 'diff', 'HEAD', '--', ...allow));
  for (const f of git(REPO, 'ls-files', '--others', '--exclude-standard', '--', ...allow).split('\n').filter(Boolean)) {
    h.update(f + '\0');
    h.update(fs.readFileSync(path.join(REPO, f)));
  }
  return h.digest('hex');
}

/** Kiểm tra quyền giao task, tạo worktree nếu chưa có, đánh dấu trạng thái. Dùng chung cho `run` và `start`. */
function dispatch(run, id, mark) {
  return withLock(run, 'dispatch', async () => {
    const { spec, st } = loadTask(run, id);
    const state = effective(st);
    if (state === 'running' || state === 'working') die(`Task ${id} đang chạy.`);
    if (state === 'merged') die(`Task ${id} đã merge.`);
    if (state === 'interrupted') killTree(st.codexPid); // Codex mồ côi: không để 2 agent cùng sửa một worktree
    if (st.rounds >= run.maxRounds && !one('extra-round')) die(`Task ${id} đã hết ${run.maxRounds} vòng. Dừng và báo User (User đồng ý thêm thì dùng --extra-round 1).`);
    const notDone = spec.deps.filter(d => loadTask(run, d).st.status !== 'merged');
    if (notDone.length) die(`Task ${id} còn chờ: ${notDone.join(', ')}`);
    const running = run.tasks.filter(t => busy(loadTask(run, t.id).st)).length;
    if (running >= run.maxParallel) die(`Đang có ${running} task chạy (tối đa ${run.maxParallel}). Chờ một task xong.`, 5);
    if (!st.worktree || !fs.existsSync(st.worktree)) {
      st.worktree = path.join(REPO, '.worktrees', `${run.id}-${id}`);
      st.branch = `task/${run.id}-${id}`;
      st.base = git(run.integration, 'rev-parse', 'HEAD');
      delete st.session;
      const exists = gitTry(REPO, 'rev-parse', '--verify', st.branch).status === 0;
      git(REPO, 'worktree', 'add', ...(exists ? [st.worktree, st.branch] : ['-b', st.branch, st.worktree, st.base]));
      prepare(st.worktree);
    }
    delete st.gate;
    mark(spec, st);
    saveTask(run, id, st);
    return st;
  });
}

/** Chạy toàn bộ kiểm tra cho một worktree. Trả {ok, lines, fails}. */
async function gate(run, { wt, base, allow, tests, name }) {
  const lines = [], logDir = path.join(runDir(run), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  let ok = true;
  const bad = m => { ok = false; lines.push('FAIL ' + m); };
  const files = changedFiles(wt, base);

  if (allow) {
    const out = files.filter(f => !inScope(f, allow));
    if (out.length) bad('ngoài phạm vi: ' + out.join(', '));
    if (!files.length) bad('không có thay đổi nào');
  }
  const present = files.filter(f => fs.existsSync(path.join(wt, f)));
  for (const f of present) {
    const p = path.join(wt, f);
    if (fs.statSync(p).isFile() && /^(<{7}|>{7}) /m.test(fs.readFileSync(p, 'utf8'))) bad('còn dấu conflict: ' + f);
  }
  const js = [...new Set([...present.filter(f => /\.(c|m)?js$/.test(f)), 'apps/web/server.js', 'server.js', 'db.js'])]
    .filter(f => fs.existsSync(path.join(wt, f)));
  for (const f of js) {
    const r = sh(wt, process.execPath, ['--check', f]);
    if (r.status !== 0) bad(`node --check ${f}: ${(r.stderr || '').split('\n').slice(0, 5).join(' | ')}`);
  }

  const smoke = 'apps/web/tests/phase1_smoke_test.js';
  const cmds = [...tests];
  if (fs.existsSync(path.join(wt, smoke))) cmds.unshift('node ' + smoke);
  const fails = [];
  if (ok && cmds.length) {
    const port = await freePort();
    const spare = await freePort();
    const server = fs.existsSync(path.join(wt, 'apps/web/server.js'))
      ? await startServer(wt, port, path.join(logDir, name + '.server.log'), false) : null;
    try {
      const shim = writeShim(runDir(run));
      const env = {
        ...process.env, SONGSONG_PORT: String(port), PORT: String(spare),
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${JSON.stringify(shim.replace(/\\/g, '/'))}`.trim(),
      };
      cmds.forEach((c, i) => {
        const r = spawnSync(c, { cwd: wt, env, shell: true, encoding: 'utf8', timeout: 5 * 60000, maxBuffer: 64 * 1024 * 1024 });
        const out = (r.stdout || '') + (r.stderr || '');
        const log = path.join(logDir, `${name}.test${i}.log`);
        fs.writeFileSync(log, out);
        if (r.status === 0) { lines.push('PASS ' + c); return; }
        const names = failNames(out);
        fails.push(...names);
        const known = names.length && run.baselineFails && names.every(n => run.baselineFails.includes(n));
        if (known) lines.push(`PASS* ${c} (chỉ còn ${names.length} lỗi đã có sẵn từ trước)`);
        else bad(`${c} → ${names.slice(0, 5).join('; ') || out.trim().split('\n').slice(-5).join(' | ')} (log: ${path.relative(REPO, log)})`);
      });
    } finally { if (server) killTree(server.pid); }
  }
  return { ok, lines, fails };
}

// ---------- plan ----------
const overlap = (a, b) => a.some(x => b.some(y => x === y || (x.endsWith('/') && y.startsWith(x)) || (y.endsWith('/') && x.startsWith(y))));

function validatePlan(plan, planDir) {
  if (!Array.isArray(plan.tasks) || !plan.tasks.length) die('plan.json thiếu tasks[]');
  const ids = new Set();
  for (const t of plan.tasks) {
    if (!/^[a-z0-9][a-z0-9-]{0,30}$/.test(t.id || '')) die('id task phải là chữ thường/số/gạch ngang: ' + t.id);
    if (ids.has(t.id) || t.id === 'integration') die('id trùng hoặc dành riêng: ' + t.id);
    ids.add(t.id);
    if (!t.title) die(`task ${t.id} thiếu title`);
    if (!Array.isArray(t.files) || !t.files.length) die(`task ${t.id} thiếu files[] (danh sách file được phép sửa)`);
    t.files = t.files.map(f => f.replace(/\\/g, '/').replace(/^\.\//, ''));
    t.deps = t.deps || []; t.tests = t.tests || [];
    const spec = path.resolve(planDir, t.spec || `tasks/${t.id}.md`);
    if (!fs.existsSync(spec)) die(`task ${t.id}: không thấy file đặc tả ${spec}`);
    t.specText = fs.readFileSync(spec, 'utf8');
  }
  const byId = Object.fromEntries(plan.tasks.map(t => [t.id, t]));
  const ancestors = (id, seen = new Set(), stack = new Set()) => {
    if (stack.has(id)) die('deps bị vòng tại task ' + id);
    stack.add(id);
    for (const d of byId[id].deps) {
      if (!byId[d]) die(`task ${id} phụ thuộc task không tồn tại: ${d}`);
      seen.add(d); ancestors(d, seen, stack);
    }
    stack.delete(id);
    return seen;
  };
  const anc = Object.fromEntries(plan.tasks.map(t => [t.id, ancestors(t.id)]));
  plan.tasks.forEach((a, i) => plan.tasks.slice(i + 1).forEach(b => {
    if (!anc[a.id].has(b.id) && !anc[b.id].has(a.id) && overlap(a.files, b.files)) {
      die(`task ${a.id} và ${b.id} cùng sửa một file mà chạy song song. Thêm "deps" để chạy lần lượt, hoặc gộp hai task.`);
    }
  }));
}

function buildPrompt(spec, st, fixText) {
  const rules = `Hard rules:
- Work only inside the current directory (a git worktree). Never edit anything outside it.
- Edit ONLY these files (a trailing "/" means the whole folder): ${spec.files.join(', ')}
- Minimal surgical edits; keep every comment and error branch; no refactors, renames or clean-ups elsewhere.
- Other agents are working on other tasks in parallel; do not touch their areas.
- NEVER run git commit/add/push/merge/restore/checkout/reset/clean/stash, deploy scripts, or kill processes. Do not touch .env, data.db, secrets, node_modules.
- Do not start servers or run tests that need port 3000: the orchestrator runs them after you finish.
- After editing run \`node --check\` on every touched .js file.
- Never change product code only to make a test pass.
- Final message: max 15 lines — files touched, what you could not do, open risks.`;
  if (fixText && st.session) return `Fix round for the same task. The reviewer found problems; fix all of them.\n\n${fixText}\n\n${rules}\n`;
  return `You are the implementer of one task. Read AGENTS.md first.\n\n${rules}\n\n# Task ${spec.id}: ${spec.title}\n\n${spec.specText}\n${fixText ? '\n# Also fix\n\n' + fixText + '\n' : ''}`;
}

async function runCodex(run, id, st, prompt, timeoutMin, model) {
  const logDir = path.join(runDir(run), 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  const log = path.join(logDir, id + '.codex.log');
  const last = path.join(logDir, id + '.last.md');
  fs.rmSync(last, { force: true });
  const cfg = ['-c', 'sandbox_mode=workspace-write'];
  const args = st.session
    ? ['exec', 'resume', ...cfg, '-o', last, st.session, '-']
    : ['exec', '--sandbox', 'workspace-write', '-C', st.worktree, '-o', last, '-'];
  if (model) args.splice(-1, 0, '-m', model); // `resume` không giữ model cũ, nên truyền ở mọi vòng
  const q = a => (WIN && /[\s&()^]/.test(a) ? `"${a}"` : a);
  const fd = fs.openSync(log, 'w');
  const child = spawn(process.env.SONGSONG_CODEX || 'codex', args.map(q), {
    cwd: st.worktree, stdio: ['pipe', fd, fd], detached: !WIN, shell: WIN,
  });
  fs.closeSync(fd);
  st.codexPid = child.pid; saveTask(run, id, st);
  const stop = () => { killTree(child.pid); process.exit(2); };
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; killTree(child.pid); }, timeoutMin * 60000);
  const code = await new Promise(resolve => {
    child.on('error', e => { fs.appendFileSync(log, '\n' + e.message); resolve(127); });
    child.on('close', resolve);
    child.stdin.on('error', () => { /* codex thoát sớm */ });
    child.stdin.end(prompt);
  });
  clearTimeout(timer);
  delete st.codexPid;
  const m = fs.readFileSync(log, 'utf8').match(/session id:\s*([0-9a-fA-F-]{36})/);
  if (m) st.session = m[1];
  return { code: timedOut ? 'timeout' : code, last: fs.existsSync(last) ? fs.readFileSync(last, 'utf8') : '', log };
}

function writeDiff(run, id, st) {
  const file = path.join(runDir(run), 'logs', id + '.diff');
  let diff = git(st.worktree, 'diff', st.base, '--', '.', ':(exclude)node_modules');
  for (const f of git(st.worktree, 'ls-files', '--others', '--exclude-standard').split('\n').filter(f => f && f !== 'node_modules')) {
    diff += '\n' + gitTry(st.worktree, 'diff', '--no-index', '--', WIN ? 'NUL' : '/dev/null', f).stdout;
  }
  fs.writeFileSync(file, diff + '\n');
  return path.relative(REPO, file);
}

async function runGate(run, id, spec, st) {
  const r = await gate(run, { wt: st.worktree, base: st.base, allow: spec.files, tests: spec.tests, name: id });
  st.gate = { ok: r.ok, lines: r.lines, fingerprint: fingerprint(st.worktree, st.base) };
  st.status = r.ok ? 'review' : 'gate-failed';
  saveTask(run, id, st);
  console.log(r.lines.join('\n') || '(chỉ kiểm cú pháp: PASS)');
  console.log(`GATE=${r.ok ? 'PASS' : 'FAIL'} task=${id} vòng=${st.rounds}/${run.maxRounds}`);
  console.log(git(st.worktree, 'diff', '--stat', st.base).split('\n').slice(-15).join('\n'));
  console.log('Diff đầy đủ: ' + writeDiff(run, id, st));
  return r.ok;
}

// ---------- lệnh ----------
const commands = {
  async init() {
    const planFile = path.resolve(pos[0] || die('Dùng: init <plan.json>'));
    const plan = readJson(planFile);
    validatePlan(plan, path.dirname(planFile));
    const dirty = git(REPO, 'status', '--porcelain', '--untracked-files=no');
    if (dirty && !opt['allow-dirty']) die('Repo chính còn thay đổi chưa commit (worktree sẽ KHÔNG thấy chúng):\n' + dirty + '\nCommit trước, hoặc thêm --allow-dirty nếu chắc chắn không task nào cần tới.');
    const engine = one('engine') || 'codex';
    if (!['codex', 'claude'].includes(engine)) die('--engine phải là codex hoặc claude');
    if (engine === 'codex' && !process.env.SONGSONG_CODEX) {
      if (sh(REPO, 'codex', ['--version'], { shell: WIN }).status !== 0) die('Không tìm thấy codex CLI.');
      if (!(await portBusy(20128))) die('9ROUTER_DOWN: 127.0.0.1:20128 không phản hồi.', 3);
    }
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(4, 14);
    const id = (one('name') || 'ss').toLowerCase().replace(/[^a-z0-9-]/g, '-') + '-' + stamp;
    if (fs.existsSync(path.join(STORE, id))) die('Run đã tồn tại: ' + id);

    const exclude = path.resolve(REPO, git(REPO, 'rev-parse', '--git-common-dir'), 'info', 'exclude');
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    const cur = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
    const add = ['.worktrees/', 'node_modules', '.bangiao/'].filter(l => !cur.split('\n').includes(l));
    if (add.length) fs.appendFileSync(exclude, '\n' + add.join('\n') + '\n');

    const run = {
      engine, id, model: one('model') || plan.model || '', goal: plan.goal || '', base: one('base') ? git(REPO, 'rev-parse', one('base')) : git(REPO, 'rev-parse', 'HEAD'), // --base <nhánh>: làm tiếp trên nhánh khác main
      baseBranch: one('base') || git(REPO, 'rev-parse', '--abbrev-ref', 'HEAD'),
      branch: 'integrate/' + id, integration: path.join(REPO, '.worktrees', id + '-integration'),
      maxParallel: plan.maxParallel || 3, maxRounds: plan.maxRounds || 4, baselineFails: [], tasks: plan.tasks,
    };
    git(REPO, 'worktree', 'add', '-b', run.branch, run.integration, run.base);
    prepare(run.integration);
    console.log('Đang chạy baseline trên code gốc...');
    const b = await gate(run, { wt: run.integration, base: run.base, tests: [], name: 'baseline' });
    if (!b.ok) {
      if (!opt['allow-baseline-fail'] || !b.fails.length) {
        removeWorktree(run.integration); git(REPO, 'branch', '-D', run.branch);
        die('Code gốc đã FAIL sẵn, chưa giao việc được:\n' + b.lines.join('\n') + '\n(--allow-baseline-fail chỉ bỏ qua các bài [FAIL] có tên)', 1);
      }
      run.baselineFails = b.fails;
    }
    writeJson(path.join(runDir(run), 'run.json'), run);
    fs.writeFileSync(CURRENT, id);
    console.log(`RUN=${id}\nNhánh tổng hợp: ${run.branch}\nWorktree tổng hợp: ${path.relative(REPO, run.integration)}`);
    console.log(`Task: ${run.tasks.map(t => t.id).join(', ')} | song song tối đa ${run.maxParallel} | tối đa ${run.maxRounds} vòng/task`);
    await commands.status();
  },

  async status() {
    const run = loadRun();
    const all = Object.fromEntries(run.tasks.map(t => [t.id, loadTask(run, t.id)]));
    console.log(`RUN ${run.id} → ${run.branch}`);
    for (const t of run.tasks) {
      const { st } = all[t.id];
      const waiting = t.deps.filter(d => all[d].st.status !== 'merged');
      console.log(`  ${t.id.padEnd(22)} ${effective(st).padEnd(12)} vòng ${st.rounds}${waiting.length ? '  chờ: ' + waiting.join(',') : ''}`);
    }
    const ready = run.tasks.filter(t => all[t.id].st.status === 'pending' && t.deps.every(d => all[d].st.status === 'merged'));
    console.log('SẴN SÀNG CHẠY: ' + (ready.map(t => t.id).join(' ') || '(không có)'));
    if (run.server) console.log('Server test (đã đăng nhập sẵn): xem địa chỉ bằng `node .agents/scripts/test_serve.js status --root ' + run.integration + '`');
  },

  async run() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: run <taskId> [--fix <file>] [--timeout <phút>]');
    const fixText = one('fix') ? fs.readFileSync(path.resolve(one('fix')), 'utf8') : '';
    const timeout = Number(one('timeout') || 30);
    if (!(timeout > 0)) die('--timeout phải là số phút > 0');

    if (run.engine === 'claude') die('Run này dùng subagent Claude: dùng `start` + `done`, không dùng `run`.');
    const st = await dispatch(run, id, (_, t) => { t.status = 'running'; t.pid = process.pid; });

    const { spec } = loadTask(run, id);
    const model = spec.model || run.model || '';
    console.log(`[CODEX] >>> START | ${id}: ${spec.title} | vòng ${st.rounds + 1}${st.session ? ' (resume)' : ''}${model ? ' | model ' + model : ''}`);
    const res = await runCodex(run, id, st, buildPrompt(spec, st, fixText), timeout, model);
    console.log(`[CODEX] <<< END | ${id} | exit=${res.code}`);
    if (res.code !== 0) {
      st.status = 'codex-failed'; saveTask(run, id, st);
      console.log(fs.readFileSync(res.log, 'utf8').trim().split('\n').slice(-15).join('\n'));
      process.exitCode = res.code === 'timeout' ? 2 : 1;
      return;
    }
    st.rounds++;
    console.log('--- codex ---\n' + res.last.split('\n').slice(0, 20).join('\n'));
    if (!(await runGate(run, id, spec, st))) process.exitCode = 1;
  },

  // Claude: chuẩn bị worktree + file đề bài; phiên chính giao file đó cho một subagent.
  async start() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: start <taskId> [--fix <file>]');
    if (run.engine !== 'claude') die('Run này dùng Codex: dùng `run`.');
    const fixText = one('fix') ? fs.readFileSync(path.resolve(one('fix')), 'utf8') : '';
    const st = await dispatch(run, id, (spec, t) => { t.status = 'working'; t.mainSnap = mainSnapshot(spec.files); });
    const { spec } = loadTask(run, id);
    const file = path.join(runDir(run), 'prompts', id + '.md');
    const where = `Your worktree (absolute path): ${st.worktree}
Your shell starts in a DIFFERENT checkout (the main repository) that you must not change:
- use absolute paths under the worktree for every Read/Grep/Edit/Write, and begin every Bash command with \`cd "${st.worktree}" &&\`;
- never use any MCP tool that edits code (they point at the main repository).

`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, where + buildPrompt(spec, {}, fixText));
    console.log(`START ${id}: ${spec.title} | vòng ${st.rounds + 1}${spec.model ? ' | model ' + spec.model : ''}`);
    console.log('WORKTREE=' + st.worktree);
    console.log('PROMPT=' + file);
  },

  // Claude: subagent đã trả về → tính một vòng và chạy gate.
  async done() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: done <taskId>');
    const { spec, st } = loadTask(run, id);
    if (st.status !== 'working') die(`Task ${id} không ở trạng thái working (${effective(st)}).`);
    st.rounds++;
    const leaked = mainSnapshot(spec.files) !== st.mainSnap;
    delete st.mainSnap;
    await runGate(run, id, spec, st);
    if (leaked) {
      const msg = 'FAIL file của task bị đổi trong REPO CHÍNH (subagent ghi nhầm, hoặc User vừa sửa). Kiểm tra `git status` ở repo chính rồi mới `gate` lại.';
      st.gate.ok = false; st.gate.lines.push(msg); st.status = 'gate-failed'; saveTask(run, id, st);
      console.log(msg + '\nGATE=FAIL task=' + id);
    }
    if (!st.gate.ok) process.exitCode = 1;
  },

  async gate() {
    const run = loadRun();
    const { spec, st } = loadTask(run, pos[0]);
    if (!st.worktree || !fs.existsSync(st.worktree)) die('Task chưa có worktree.');
    if (busy(st)) die('Task đang chạy (subagent: dùng `done`).');
    if (!(await runGate(run, pos[0], spec, st))) process.exitCode = 1;
  },

  // Trả một file ngoài phạm vi về bản gốc (hoặc xoá nếu là file mới).
  async drop() {
    const run = loadRun();
    const { spec, st } = loadTask(run, pos[0]);
    const file = (pos[1] || die('Dùng: drop <taskId> <file>')).replace(/\\/g, '/');
    if (busy(st)) die('Task đang chạy.');
    if (inScope(file, spec.files) || !changedFiles(st.worktree, st.base).includes(file)) die('Chỉ drop được file đã đổi và nằm NGOÀI phạm vi.');
    if (gitTry(st.worktree, 'cat-file', '-e', `${st.base}:${file}`).status === 0) git(st.worktree, 'checkout', st.base, '--', file);
    else { gitTry(st.worktree, 'rm', '--cached', '--ignore-unmatch', '-q', '--', file); fs.rmSync(path.join(st.worktree, file), { force: true }); }
    console.log('Đã trả về gốc: ' + file);
  },

  async approve() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: approve <taskId>');
    await withLock(run, 'merge', async () => {
      const { spec, st } = loadTask(run, id);
      if (st.status === 'merged') die('Task đã merge.');
      if (st.status !== 'review' || !st.gate || !st.gate.ok) die(`Task ${id} chưa qua gate (trạng thái ${effective(st)}).`);
      const review = path.join(runDir(run), 'reviews', id + '.md');
      if (!fs.existsSync(review) || !/^PHAN QUYET:\s*CHOT\s*$/.test(fs.readFileSync(review, 'utf8').split('\n')[0].trim())) {
        die(`Thiếu biên bản review "PHAN QUYET: CHOT" ở dòng đầu: ${path.relative(REPO, review)}`);
      }
      if (fingerprint(st.worktree, st.base) !== st.gate.fingerprint) die('Code đã đổi sau lần gate. Chạy lại `gate` rồi review lại.');

      const files = changedFiles(st.worktree, st.base);
      git(st.worktree, 'add', '-A', '--', ...files);
      const merging = gitTry(st.worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD').status === 0;
      if (merging || git(st.worktree, 'diff', '--cached', '--name-only')) {
        const msg = [spec.commit || `chore(songsong): ${spec.title}`, `Implemented via ${run.engine === 'claude' ? 'a Claude subagent' : 'Codex'} (task ${id}, run ${run.id}).`];
        if (opt.trailer) msg.push(opt.trailer.join('\n'));
        git(st.worktree, 'commit', ...msg.flatMap(m => ['-m', m]));
      }

      if (git(run.integration, 'status', '--porcelain', '--untracked-files=no')) die('Worktree tổng hợp đang có thay đổi chưa commit (User sửa tay?). Xử lý trước khi merge.');
      const before = git(run.integration, 'rev-parse', 'HEAD');
      const m = gitTry(run.integration, 'merge', '--no-ff', '-m', `merge(songsong): ${id} - ${spec.title}`, st.branch);
      if (m.status !== 0) {
        gitTry(run.integration, 'merge', '--abort');
        die(`CONFLICT khi merge ${id}. Chạy: sync ${id} → run ${id} --fix <file> → review lại → approve.`, 6);
      }
      const merged = run.tasks.filter(t => t.id === id || loadTask(run, t.id).st.status === 'merged');
      const g = await gate(run, { wt: run.integration, base: before, tests: [...new Set(merged.flatMap(t => t.tests))], name: 'integration-' + id });
      if (!g.ok) {
        git(run.integration, 'reset', '--keep', before);
        console.log(g.lines.join('\n'));
        st.status = 'integration-failed'; saveTask(run, id, st);
        die(`Merge ${id} làm hỏng bản tổng hợp → đã hoàn tác merge. Chạy: sync ${id} rồi run ${id} --fix <file>.`, 1);
      }
      st.status = 'merged'; st.commit = git(run.integration, 'rev-parse', 'HEAD');
      saveTask(run, id, st);
      removeWorktree(st.worktree);
      git(REPO, 'worktree', 'prune');
      // -D an toàn: vừa merge thành công vào nhánh tổng hợp ở ngay trên.
      git(REPO, 'branch', '-D', st.branch);
      console.log(`MERGED ${id} → ${run.branch} @ ${st.commit.slice(0, 8)} (đã xoá worktree + nhánh task)`);
    });
    await commands.status();
  },

  // Kéo bản tổng hợp mới nhất vào worktree task (khi conflict hoặc gate tổng hợp FAIL).
  async sync() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: sync <taskId>');
    const { st } = loadTask(run, id);
    if (!st.worktree || !fs.existsSync(st.worktree)) die('Task chưa có worktree.');
    if (busy(st)) die('Task đang chạy.');
    if (gitTry(st.worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD').status === 0) die('Đang merge dở trong worktree task; để Codex giải quyết rồi approve.');
    const files = changedFiles(st.worktree, st.base);
    if (files.length) {
      git(st.worktree, 'add', '-A', '--', ...files);
      if (git(st.worktree, 'diff', '--cached', '--name-only')) git(st.worktree, 'commit', '-m', `wip(songsong): ${id}`);
    }
    const head = git(run.integration, 'rev-parse', 'HEAD');
    const m = gitTry(st.worktree, 'merge', '--no-edit', head);
    const conflicts = git(st.worktree, 'diff', '--name-only', '--diff-filter=U');
    if (m.status !== 0 && !conflicts) die('git merge lỗi: ' + m.stderr, 1);
    st.base = head; st.status = 'needs-fix'; delete st.gate;
    saveTask(run, id, st);
    console.log(conflicts ? 'CONFLICT (giao Codex giải quyết):\n' + conflicts : 'Đã đồng bộ, không conflict. Chạy `gate` hoặc `run --fix`.');
  },

  async abandon() {
    const run = loadRun();
    const id = pos[0] || die('Dùng: abandon <taskId> [--remove]');
    const { st } = loadTask(run, id);
    if (st.status === 'merged') die('Task đã merge.');
    if (effective(st) === 'running') { killTree(st.codexPid); killTree(st.pid); }
    if (opt.remove && st.worktree) { removeWorktree(st.worktree); gitTry(REPO, 'branch', '-D', st.branch); }
    st.status = 'abandoned'; saveTask(run, id, st);
    console.log(`Đã bỏ task ${id}${opt.remove ? ' (xoá worktree)' : ' (giữ worktree: ' + st.worktree + ')'}`);
  },

  async serve() {
    const run = loadRun();
    if (!run.tasks.some(t => loadTask(run, t.id).st.status === 'merged')) die('Chưa có task nào merge xong.');
    // Server test đăng nhập sẵn (AGENTS.md quy tắc 15): start tự dừng bản cũ và tự chọn cổng.
    const args = [path.join(REPO, '.agents', 'scripts', 'test_serve.js'), 'start', '--root', run.integration];
    if (!opt['keep-data']) args.push('--refresh');
    const r = spawnSync(process.execPath, args, { cwd: REPO, stdio: 'inherit' });
    if (r.status !== 0) die('test_serve không khởi động được server.');
    run.server = { testServe: true };
    writeJson(path.join(runDir(run), 'run.json'), run);
    const left = run.tasks.filter(t => loadTask(run, t.id).st.status !== 'merged').map(t => t.id);
    console.log(left.length ? 'CHƯA có trong bản này: ' + left.join(', ') : 'Bản này có đủ tất cả task.');
  },

  async stop() {
    const run = loadRun();
    if (!run.server) return console.log('Không có server test.');
    spawnSync(process.execPath, [path.join(REPO, '.agents', 'scripts', 'test_serve.js'), 'stop', '--root', run.integration], { cwd: REPO, stdio: 'inherit' });
    delete run.server;
    writeJson(path.join(runDir(run), 'run.json'), run);
  },

  async cleanup() {
    const run = loadRun();
    const inMain = gitTry(REPO, 'merge-base', '--is-ancestor', run.branch, 'HEAD').status === 0;
    if (run.tasks.some(t => { const e = effective(loadTask(run, t.id).st); return e === 'running' || (e === 'working' && !opt.discard); })) die('Còn task đang chạy.');
    if (!inMain && !opt.discard) die(`${run.branch} CHƯA merge vào nhánh hiện tại. Merge trước, hoặc --discard để vứt bỏ (chỉ khi User yêu cầu).`);
    if (run.server) await commands.stop();
    for (const t of run.tasks) {
      const { st } = loadTask(run, t.id);
      if (st.worktree && st.status !== 'merged') { removeWorktree(st.worktree); gitTry(REPO, 'branch', '-D', st.branch); }
    }
    removeWorktree(run.integration);
    git(REPO, 'worktree', 'prune');
    git(REPO, 'branch', '-D', run.branch);
    fs.rmSync(CURRENT, { force: true });
    console.log('Đã dọn run ' + run.id + ' (log còn ở .bangiao/songsong/).');
  },
};

(async () => {
  if (!commands[cmd]) die('Lệnh: init | status | run | start | done | gate | drop | approve | sync | abandon | serve | stop | cleanup');
  await commands[cmd]();
})().catch(e => {
  console.error('LỖI: ' + (e instanceof Fail ? e.message : e.stack));
  process.exit(e.code && Number.isInteger(e.code) ? e.code : 1);
});
