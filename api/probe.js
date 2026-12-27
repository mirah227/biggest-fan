// Temporary, one-off speed test. Reads a few public profiles once, saves the timings, never pays twice.
import * as store from '../lib/store.js';
import { run } from '../lib/mindcase.js';
import { json, cardKey } from '../lib/http.js';
const KEY = 'probe:v2';
export default async function handler(req, res) {
  try {
    const saved = await store.get(KEY);
    if (saved) return json(res, 200, saved);
    if (!process.env.MINDCASE_API_KEY || !(await store.claim('probe2:lock', 1, 3600))) return json(res, 202, { working: true });
    const t0 = Date.now(), opt = { stamp: 'speed1', deadline: t0 + 52_000 }, out = { runs: [] };
    out.passport = (await store.get(cardKey('Gemcoin20')))?.card?.took || null;
    const time = async (label, id, p) => { const s = Date.now(); try { const r = await run(id, p, opt); out.runs.push([label, Date.now() - s, r.length, Object.keys(r[0]?.author || {}).join()]); } catch (e) { out.runs.push([label, Date.now() - s, String(e.message).slice(0, 80)]); } };
    await time('profile alone', 'twitter/profiles', { inputs: ['mindcase_co'] });
    await time('profile again', 'twitter/profiles', { inputs: ['NASA'] });
    await time('one post', 'twitter/tweets', { inputs: 'mindcase_co', maxResults: 1 });
    await Promise.all(['github', 'vercel', 'figma'].map(h => time('three at once: ' + h, 'twitter/profiles', { inputs: [h] })));
    await store.set(KEY, out, 86400);
    return json(res, 200, out);
  } catch (e) { console.error(e); return json(res, 502, { error: 'failed' }); }
}
