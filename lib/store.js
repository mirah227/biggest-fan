// Saved results. Uses Upstash Redis when connected, memory when running locally.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const persistent = Boolean(url && token);
const mem = new Map();

async function redis(...cmd) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd.map(String)),
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error('Store error: ' + (j.error || r.status));
  return j.result;
}
function live(key) {
  const e = mem.get(key);
  if (e && e.until < Date.now()) { mem.delete(key); return null; }
  return e || null;
}
export async function get(key) {
  if (persistent) { const v = await redis('GET', key); return v ? JSON.parse(v) : null; }
  return live(key)?.value ?? null;
}
export async function set(key, value, seconds) {
  if (persistent) return redis('SET', key, JSON.stringify(value), 'EX', seconds);
  mem.set(key, { value, until: Date.now() + seconds * 1000 });
}
/** Saves only if the key is new. Returns true if it was. */
export async function claim(key, value, seconds) {
  if (persistent) return (await redis('SET', key, JSON.stringify(value), 'EX', seconds, 'NX')) === 'OK';
  if (live(key)) return false;
  mem.set(key, { value, until: Date.now() + seconds * 1000 });
  return true;
}
export async function count(key, seconds, by = 1) {
  if (persistent) {
    const n = await redis('INCRBY', key, by);
    if (n === by) await redis('EXPIRE', key, seconds);
    return n;
  }
  const n = (live(key)?.value || 0) + by;
  mem.set(key, { value: n, until: mem.get(key)?.until || Date.now() + seconds * 1000 });
  return n;
}
export async function drop(key) {
  if (persistent) return redis('DEL', key);
  mem.delete(key);
}
