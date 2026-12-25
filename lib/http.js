export const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
export const cleanHandle = v => {
  const s = String(v || '').trim().replace(/^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  return HANDLE.test(s) ? s : null;
};
export const query = req => new URL(req.url, 'http://x').searchParams;
export const blocked = h => (process.env.BLOCKED_HANDLES || '').toLowerCase().split(',').map(s => s.trim().replace(/^@/, '')).includes(h.toLowerCase());
export const cardKey = h => `card:v2:${h.toLowerCase()}`;
export function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
