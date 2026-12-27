// Sinh THIRD_PARTY_LICENSES.txt cho các dependency runtime (không gồm devDependencies).
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LICENSE_NAME_RE = /^licen[cs]e/i;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readJson(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function isFile(filePath) {
  try {
    return statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function findPackageDir(fromDir, name, rootDir) {
  let current = resolve(fromDir);
  const stop = resolve(rootDir);
  while (true) {
    const candidate = join(current, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (current === stop) break;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function findLicenseFile(packageDir) {
  let entries;
  try {
    entries = readdirSync(packageDir, { withFileTypes: true });
  } catch {
    return null;
  }
  const candidates = entries
    .filter((entry) => LICENSE_NAME_RE.test(entry.name) && isFile(join(packageDir, entry.name)))
    .map((entry) => entry.name)
    .sort((a, b) => {
      const rank = (name) => {
        const lower = name.toLowerCase();
        if (lower === 'license') return 0;
        if (lower === 'licence') return 1;
        if (lower === 'license.txt' || lower === 'license.md') return 2;
        if (lower === 'licence.txt' || lower === 'licence.md') return 3;
        return 4;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    });
  return candidates.length > 0 ? join(packageDir, candidates[0]) : null;
}

function licenseLabel(meta) {
  if (typeof meta.license === 'string' && meta.license.trim()) return meta.license.trim();
  if (meta.license && typeof meta.license.type === 'string' && meta.license.type.trim()) {
    return meta.license.type.trim();
  }
  if (Array.isArray(meta.licenses)) {
    const labels = meta.licenses
      .map((item) => (typeof item === 'string' ? item : item && item.type))
      .filter((item) => typeof item === 'string' && item.trim())
      .map((item) => item.trim());
    if (labels.length > 0) return labels.join(' OR ');
  }
  return 'không rõ';
}

export function collectLicenses(root = process.cwd()) {
  const rootDir = resolve(root);
  if (!existsSync(join(rootDir, 'node_modules'))) return [];
  const rootMeta = readJson(join(rootDir, 'package.json'));
  if (!rootMeta) return [];

  const queue = Object.keys(rootMeta.dependencies || {}).map((name) => ({ name, fromDir: rootDir }));
  const visitedDirs = new Set();
  const packages = new Map();

  while (queue.length > 0) {
    const { name, fromDir } = queue.shift();
    const packageDir = findPackageDir(fromDir, name, rootDir);
    if (!packageDir) continue;

    const realDir = resolve(packageDir);
    if (visitedDirs.has(realDir)) continue;
    visitedDirs.add(realDir);

    const meta = readJson(join(packageDir, 'package.json'));
    if (!meta) continue;

    const packageName = typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : name;
    const version = typeof meta.version === 'string' && meta.version.trim() ? meta.version.trim() : '0.0.0';
    const license = licenseLabel(meta);
    const licenseFile = findLicenseFile(packageDir);
    let licenseText = null;
    if (licenseFile) {
      try {
        licenseText = readFileSync(licenseFile, 'utf8').replace(/^\uFEFF/, '');
      } catch {
        licenseText = null;
      }
    }
    if (licenseText === null) {
      licenseText = `(không thấy file giấy phép; license theo package.json: ${license})`;
    }

    const key = `${packageName}@${version}`;
    if (!packages.has(key)) {
      packages.set(key, { name: packageName, version, license, licenseText });
    }

    for (const depName of Object.keys(meta.dependencies || {})) {
      queue.push({ name: depName, fromDir: packageDir });
    }
  }

  return [...packages.values()];
}

function formatLicenses(packages) {
  return packages
    .map(({ name, version, license, licenseText }) => {
      const body = licenseText.endsWith('\n') ? licenseText : `${licenseText}\n`;
      return `== ${name}@${version} (${license}) ==\n${body}`;
    })
    .join('\n');
}

function main() {
  if (!existsSync(join(ROOT, 'node_modules'))) {
    console.warn('Cảnh báo: không tìm thấy node_modules; bỏ qua tạo THIRD_PARTY_LICENSES.txt.');
    return;
  }
  const packages = collectLicenses(ROOT);
  if (packages.length === 0) {
    console.warn('Cảnh báo: không tìm thấy gói dependency runtime nào; bỏ qua tạo THIRD_PARTY_LICENSES.txt.');
    return;
  }
  writeFileSync(join(ROOT, 'THIRD_PARTY_LICENSES.txt'), formatLicenses(packages), 'utf8');
  console.log(`Đã ghi ${packages.length} giấy phép vào THIRD_PARTY_LICENSES.txt`);
}

const entryPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (entryPath && entryPath === resolve(fileURLToPath(import.meta.url))) {
  main();
}
