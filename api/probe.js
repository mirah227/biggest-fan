// Temporary, one-off check of what Mindcase returns for a whole year. Reads one fixed account, saves the answer, never pays twice.
import * as store from '../lib/store.js';
import { run, Pending } from '../lib/mindcase.js';
import { repliesTo, findFans } from '../lib/score.js';
import { json } from '../lib/http.js';
const H = 'Gemcoin20', KEY = 'probe:v1';
const balance = async () => Number((await (await fetch('https://api.mindcase.co/v1/balance', { headers: { Authorization: `Bearer ${process.env.MINDCASE_API_KEY}` } })).json()).usd_remaining);
const day = t => { const d = new Date(Date.parse(t.postedDate || '')); return isNaN(d) ? null : d.toISOString(); };
const sum = rows => {
  const d = rows.map(day).filter(Boolean).sort(), m = {};
  d.forEach(x => { m[x.slice(0, 7)] = (m[x.slice(0, 7)] || 0) + 1; });
  return { rows: rows.length, first: d[0], last: d.at(-1), months: m, replies: rows.filter(r => r.isReply).length, reposts: rows.filter(r => r.retweetedTweetUrl).length, mentions: rows.filter(r => r.mentions?.length).length, likes: rows.map(r => Number(r.likes) || 0).slice(0, 20) };
};
export default async function handler(req, res) {
  try {
    const saved = await store.get(KEY);
    if (saved) return json(res, 200, saved);
    if (!process.env.MINDCASE_API_KEY) return json(res, 503, {});
    if (await store.count('probe:tries', 86400) > 6 || !(await store.claim('probe:lock', 1, 65))) return json(res, 202, { working: true });
    let before = await store.get('probe:before');
    if (before == null) { before = await balance(); await store.set('probe:before', before, 86400); }
    const t0 = Date.now(), opt = { stamp: 'probe1', deadline: t0 + 50_000 }, out = {};
    const Y = { dateFrom: '2026-01-01', dateTo: '2026-12-26' };
    const jobs = {
      q1: ['twitter/tweets', { inputs: H, dateFrom: '2026-01-01', dateTo: '2026-03-31', maxResults: 30 }],
      q2: ['twitter/tweets', { inputs: H, dateFrom: '2026-04-01', dateTo: '2026-06-30', maxResults: 30 }],
      q3: ['twitter/tweets', { inputs: H, dateFrom: '2026-07-01', dateTo: '2026-09-30', maxResults: 30 }],
      q4: ['twitter/tweets', { inputs: H, dateFrom: '2026-10-01', dateTo: '2026-12-26', maxResults: 30 }],
      year: ['twitter/tweets', { inputs: H, ...Y, maxResults: 100 }],
      top: ['twitter/tweets', { query: `from:${H} -filter:replies min_faves:10`, ...Y, maxResults: 20 }],
      replies: ['twitter/tweets', { query: `to:${H} -from:${H}`, ...Y, maxResults: 40 }],
      profile: ['twitter/profiles', { inputs: [H] }],
    };
    await Promise.all(Object.entries(jobs).map(async ([k, [id, p]]) => {
      try {
        const rows = await run(id, p, opt);
        out[k] = k === 'profile' ? { followers: rows[0]?.followers, created: rows[0]?.accountCreated, name: !!rows[0]?.displayName, tweets: rows[0]?.tweets } : sum(rows);
        if (k === 'replies') out[k].fans = findFans(repliesTo(rows, H), H).map(f => [f.handle, f.replies]);
      } catch (e) { out[k] = e instanceof Pending ? { pending: true } : { error: String(e.message).slice(0, 200) }; }
      out[k].ms = Date.now() - t0;
    }));
    await store.drop('probe:lock');
    if (Object.values(out).some(o => o.pending)) return json(res, 202, out);
    out.cost = +(before - await balance()).toFixed(5);
    await store.set(KEY, out, 86400);
    return json(res, 200, out);
  } catch (e) { console.error(e); return json(res, 502, { error: 'failed' }); }
}
