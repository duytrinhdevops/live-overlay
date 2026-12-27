export function waveSpec(n) {
  const wave = Math.max(1, Number.isFinite(n) ? Math.floor(n) : 1);
  const count = 6 + 2 * wave;
  const gap = Math.max(0.35, 1.0 - 0.04 * wave);
  const entries = [];

  for (let i = 0; i < count; i += 1) {
    let type = 'grunt';
    // Quái nặng ưu tiên ở mốc chia hết cho 5 để mỗi mốc chỉ một loại.
    if (wave >= 5 && (i + 1) % 5 === 0) type = 'tank';
    else if (wave >= 3 && (i + 1) % 3 === 0) type = 'runner';
    entries.push({ type, delay: i * gap });
  }

  const hasBoss = wave % 5 === 0;
  if (hasBoss) entries.push({ type: 'boss', delay: count * gap });
  return { entries, hasBoss };
}
