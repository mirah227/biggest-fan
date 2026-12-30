// Temporary health check. Makes one ID for the owner's own account at most once, and reads the site's own counters.
import * as store from '../lib/store.js';
import quick from './quick.js';
import { json } from '../lib/http.js';
export default async function handler(req, res) {
  const out = { days: {} };
  for (const d of ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30']) out.days[d] = { ids: await store.get(`day:id:${d}`), passports: await store.get(`day:${d}`) };
  try { const r = await fetch('https://api.mindcase.co/v1/balance', { headers: { Authorization: `Bearer ${process.env.MINDCASE_API_KEY}` } }); const b = await r.json(); out.credit = { status: r.status, enough: Number(b.usd_remaining) > 5 }; } catch (e) { out.credit = String(e.message).slice(0, 80); }
  if (await store.claim('health:1230', 1, 86400)) {
    const t = Date.now(); let status, body = '';
    await quick({ url: '/api/quick?h=Gemcoin20', method: 'POST', headers: { host: 'x' }, socket: {} }, { setHeader() {}, writeHead(s) { status = s; return this; }, end(b) { body = String(b || ''); }, set statusCode(s) { status = s; } });
    const j = JSON.parse(body || '{}');
    await store.set('health:result', { status, ms: Date.now() - t, title: j.id?.title, photo: !!j.id?.photo, error: j.error, working: j.working }, 86400);
  }
  out.quick = await store.get('health:result');
  return json(res, 200, out);
}
