import * as store from '../lib/store.js';
import { run, Pending, OutOfCredits } from '../lib/mindcase.js';
import { buildCard, split, pickThreads, repliesTo } from '../lib/score.js';
import { cleanHandle, query, blocked, cardKey, savedCard, visible, json } from '../lib/http.js';

const YEAR = 2026, PARTS = [['01-01', '03-31'], ['04-01', '06-30'], ['07-01', '09-30'], ['10-01', '12-31']];
const POSTS = 25, SEARCH = 40, THREADS = 4, REPLIES = 20; // about 4 cents for each new passport
const PER_MINUTE = 9; // Mindcase starts at most 60 jobs a minute, and each passport needs 6
const KEEP = 14 * 24 * 3600;

async function photo(url, size) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'pbs.twimg.com') return null;
    u.pathname = u.pathname.replace(/_(normal|bigger|200x200|400x400)(\.\w+)$/, `_${size}x${size}$2`);
    const r = await fetch(u, { signal: AbortSignal.timeout(4000), redirect: 'error' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\/(jpeg|png)$/.test(type)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length < 200_000 ? `data:${type};base64,${b.toString('base64')}` : null;
  } catch { return null; }
}

async function make(handle, stamp, zone) {
  const t0 = Date.now(), took = {};
  const timed = (name, job) => job.finally(() => { took[name] = Date.now() - t0; });
  const opt = { stamp, deadline: Date.now() + 48_000 };
  // A few posts from each part of the year, the replies people sent them, and their profile, all at the same time.
  const today = new Date(Number(stamp)).toISOString().slice(0, 10), until = d => (d < today ? d : today); // Mindcase may not accept future dates
  const jobs = await Promise.allSettled([
    timed('replies', run('twitter/tweets', { query: `to:${handle} -from:${handle}`, maxResults: SEARCH, dateFrom: `${YEAR}-01-01`, dateTo: until(`${YEAR}-12-31`) }, opt)),
    timed('profile', run('twitter/profiles', { inputs: [handle] }, opt)),
    ...PARTS.map(([from, to], i) => timed('posts' + (i + 1), run('twitter/tweets', { inputs: handle, dateFrom: `${YEAR}-${from}`, dateTo: until(`${YEAR}-${to}`), maxResults: POSTS }, opt))),
  ]);
  const bad = jobs.filter(j => j.status === 'rejected').map(j => j.reason);
  const halt = bad.find(e => e instanceof OutOfCredits) || bad.find(e => e instanceof Pending);
  if (halt) throw halt;
  bad.forEach(e => console.error(e));
  const [found, people, ...parts] = jobs.map(j => (j.status === 'fulfilled' ? j.value : null));
  if (parts.every(p => !p)) throw bad[0];
  const profile = people?.[0] || null;
  const seen = new Set(), rows = parts.flatMap(p => p || []).filter(t => { const k = t.tweetId || t.tweetUrl; return !k || (!seen.has(k) && seen.add(k)); });
  if (!rows.length) {
    if (people && !profile) return { problem: 'We could not find that account. Check the spelling.' };
    if (profile?.protected) return { problem: 'That account is private, so we cannot read its posts.' };
    return { problem: `We found no public posts from ${YEAR} on that account.` };
  }
  let heard = repliesTo(found || [], handle);
  if (!heard.length) { // nothing from the search: look under the busiest posts instead
    const picked = pickThreads(split(rows, handle).posts, THREADS);
    const results = await Promise.allSettled(picked.map(async p =>
      (await run('twitter/replies', { conversation_id: p.tweetUrl, maxResults: REPLIES }, opt)).map(r => ({ ...r, replyToTweetUrl: p.tweetUrl }))));
    const wrong = results.filter(r => r.status === 'rejected').map(r => r.reason);
    const stop = wrong.find(e => e instanceof Pending) || wrong.find(e => e instanceof OutOfCredits) || (wrong.length === picked.length && wrong[0]);
    if (stop) throw stop;
    heard = results.flatMap(r => r.value || []).filter(r => r.isReply !== false);
  }
  const card = buildCard({ handle, rows, profile, heard, zone });
  const [mine, ...theirs] = await Promise.all([
    card.photo && photo(card.photo, 400),
    ...card.fans.map((f, i) => f.photo && photo(f.photo, i ? 200 : 400)),
  ]);
  card.photo = mine || null;
  card.fans.forEach((f, i) => { f.photo = theirs[i] || null; });
  took.total = Date.now() - t0;
  card.took = took; // milliseconds, to see which step is slow
  return { card };
}

export default async function handler(req, res) {
  try {
    const q = query(req), handle = cleanHandle(q.get('h'));
    if (!handle) return json(res, 400, { error: 'Type an X handle, like @yourname.' });
    if (blocked(handle)) return json(res, 403, { error: 'This account asked not to be included.' });

    const saved = await store.get(cardKey(handle));
    if (saved) {
      return json(res, saved.card ? 200 : 404, saved.card ? { card: visible(saved.card) } : { error: saved.problem });
    }
    if (q.get('saved')) {
      const old = await savedCard(store, handle);
      return old ? json(res, 200, { card: visible(old) }) : json(res, 404, { error: 'No saved card' });
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'Use the button to make a card.' });
    if (!process.env.MINDCASE_API_KEY) return json(res, 503, { error: 'This site is not connected to Mindcase yet.' });

    const key = handle.toLowerCase(), startKey = `start:v6:${key}`, lockKey = `lock:${key}`;
    if (!(await store.claim(lockKey, 1, 65))) return json(res, 202, { working: true });
    try {
      let stamp = await store.get(startKey);
      if (!stamp) { // only a brand new request uses up the limits
        // Too many people at once: wait in line, without using up a turn.
        const minute = `minute:${Math.floor(Date.now() / 6e4)}`;
        if (Number(await store.get(minute)) >= PER_MINUTE) return json(res, 202, { working: true, line: true });
        const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
        if (await store.count(`ip:${ip}:${Math.floor(Date.now() / 36e5)}`, 3600) > Number(process.env.MAX_NEW_CARDS_PER_IP_PER_HOUR || 20))
          return json(res, 429, { error: 'Lots of passports from your network. Try again in an hour.' });
        if (await store.count(`day:${new Date().toISOString().slice(0, 10)}`, 90000) > Number(process.env.MAX_NEW_CARDS_PER_DAY || 150))
          return json(res, 429, { error: 'Today\'s passports are all gone. Come back tomorrow.' });
        await store.count(minute, 120);
        stamp = String(Date.now());
        await store.set(startKey, stamp, 3600);
      }
      const out = await make(handle, stamp, q.get('tz'));
      await store.set(cardKey(handle), out, out.card ? KEEP : 3600);
      return json(res, out.card ? 200 : 404, out.card ? { card: visible(out.card) } : { error: out.problem });
    } catch (e) {
      if (e instanceof Pending) return json(res, 202, { working: true });
      await store.drop(startKey); // a failed job must not be resumed
      throw e;
    } finally { await store.drop(lockKey); }
  } catch (e) {
    console.error(e);
    if (e instanceof OutOfCredits) return json(res, 503, { error: 'We are out of passports for now. Please check back soon.' });
    return json(res, 502, { error: 'X is being slow right now. Please try again.' });
  }
}
