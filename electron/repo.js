// Tách owner/repo từ link GitHub; trả null nếu chưa điền hoặc không đúng dạng.
export function parseRepo(url) {
  const match = /^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(String(url ?? '').trim());
  return match ? { owner: match[1], repo: match[2] } : null;
}
