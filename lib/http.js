export const HANDLE = /^[A-Za-z0-9_]{1,15}$/;
export const cleanHandle = v => {
  const s = String(v || '').trim().replace(/^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
  return HANDLE.test(s) ? s : null;
};
export const query = req => new URL(req.url, 'http://x').searchParams;
export const blocked = h => (process.env.BLOCKED_HANDLES || '').toLowerCase().split(',').map(s => s.trim().replace(/^@/, '')).includes(h.toLowerCase());
export const idKey = h => `id:v1:${h.toLowerCase()}`;
/** Mindcase starts at most 60 jobs a minute for the whole site. True when `more` jobs would not fit safely. */
export const minuteFull = async (store, more) => Number(await store.get(`jobs:${Math.floor(Date.now() / 6e4)}`)) + more > 55;
export const cardKey = h => `card:v6:${h.toLowerCase()}`;
/** The saved passport, or the older fan card, so links people already posted keep working. */
export async function savedCard(store, handle) {
  return (await store.get(cardKey(handle)))?.card || (await store.get(`card:v5:${handle.toLowerCase()}`))?.card || null;
}
/** A saved card without anyone who opted out. The first of the remaining fans is the biggest. */
export const visible = card => {
  const fans = (card.fans || []).filter(f => !blocked(f.handle));
  return { ...card, fans, fan: fans[0] || null, talk: card.talk && !blocked(card.talk) ? card.talk : null };
};
export function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}
