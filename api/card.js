import * as store from '../lib/store.js';
import { run, Pending, OutOfCredits } from '../lib/mindcase.js';
import { buildCard, split, pickThreads, repliesTo } from '../lib/score.js';
import { cleanHandle, query, blocked, cardKey, json } from '../lib/http.js';

const POSTS = 20, SEARCH = 40, THREADS = 4, REPLIES = 20; // about 3 cents for each new card
const KEEP = 14 * 24 * 3600;

async function photo(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'pbs.twimg.com') return null;
    u.pathname = u.pathname.replace(/_(normal|bigger|200x200)(\.\w+)$/, '_400x400$2');
    const r = await fetch(u, { signal: AbortSignal.timeout(4000), redirect: 'error' });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\/(jpeg|png)$/.test(type)) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length < 200_000 ? `data:${type};base64,${b.toString('base64')}` : null;
  } catch { return null; }
}

async function make(handle, stamp) {
  const t0 = Date.now(), took = {};
  const timed = (name, job) => job.finally(() => { took[name] = Date.now() - t0; });
  const opt = { stamp, deadline: Date.now() + 48_000 };
  // Their posts and the replies people sent them, both at the same time.
  const [rows, found] = await Promise.all([
    timed('posts', run('twitter/tweets', { inputs: handle, maxResults: POSTS }, opt)),
    timed('replies', run('twitter/tweets', { query: `to:${handle} -from:${handle}`, maxResults: SEARCH }, opt)).catch(e => {
      if (e instanceof Pending || e instanceof OutOfCredits) throw e;
      console.error(e);
      return [];
    }),
  ]);
  let profile = null;
  if (!rows.length) {
    [profile] = await run('twitter/profiles', { inputs: [handle] }, opt);
    if (!profile) return { problem: 'We could not find that account. Check the spelling.' };
    if (profile.protected) return { problem: 'That account is private, so we cannot read its posts.' };
    return { problem: 'That account has no posts to read yet.' };
  }
  let heard = repliesTo(found, handle);
  if (!heard.length) { // nothing from the search: look under the busiest posts instead
    const picked = pickThreads(split(rows, handle).posts, THREADS);
    const results = await Promise.allSettled(picked.map(async p =>
      (await run('twitter/replies', { conversation_id: p.tweetUrl, maxResults: REPLIES }, opt)).map(r => ({ ...r, replyToTweetUrl: p.tweetUrl }))));
    const bad = results.filter(r => r.status === 'rejected').map(r => r.reason);
    const stop = bad.find(e => e instanceof Pending) || bad.find(e => e instanceof OutOfCredits) || (bad.length === picked.length && bad[0]);
    if (stop) throw stop;
    heard = results.flatMap(r => r.value || []).filter(r => r.isReply !== false);
  }
  const card = buildCard({ handle, rows, profile, heard });
  const [mine, theirs] = await Promise.all([card.photo && photo(card.photo), card.fan?.photo && photo(card.fan.photo)]);
  card.photo = mine || null;
  if (card.fan) card.fan.photo = theirs || null;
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
      if (saved.card?.fan && blocked(saved.card.fan.handle)) saved.card.fan = null;
      return json(res, saved.card ? 200 : 404, saved.card ? { card: saved.card } : { error: saved.problem });
    }
    if (q.get('saved')) return json(res, 404, { error: 'No saved card' });
    if (req.method !== 'POST') return json(res, 405, { error: 'Use the button to make a card.' });
    if (!process.env.MINDCASE_API_KEY) return json(res, 503, { error: 'This site is not connected to Mindcase yet.' });

    const key = handle.toLowerCase(), startKey = `start:v4:${key}`, lockKey = `lock:${key}`;
    if (!(await store.claim(lockKey, 1, 65))) return json(res, 202, { working: true });
    try {
      let stamp = await store.get(startKey);
      if (!stamp) { // only a brand new request uses up the limits
        const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
        if (await store.count(`ip:${ip}:${Math.floor(Date.now() / 36e5)}`, 3600) > Number(process.env.MAX_NEW_CARDS_PER_IP_PER_HOUR || 20))
          return json(res, 429, { error: 'Lots of cards from your network. Try again in an hour.' });
        if (await store.count(`day:${new Date().toISOString().slice(0, 10)}`, 90000) > Number(process.env.MAX_NEW_CARDS_PER_DAY || 300))
          return json(res, 429, { error: 'Today\'s cards are all gone. Come back tomorrow.' });
        stamp = String(Date.now());
        await store.set(startKey, stamp, 3600);
      }
      const out = await make(handle, stamp);
      if (out.card?.fan && blocked(out.card.fan.handle)) out.card.fan = null;
      await store.set(cardKey(handle), out, out.card ? KEEP : 3600);
      return json(res, out.card ? 200 : 404, out.card ? { card: out.card } : { error: out.problem });
    } catch (e) {
      if (e instanceof Pending) return json(res, 202, { working: true });
      await store.drop(startKey); // a failed job must not be resumed
      throw e;
    } finally { await store.drop(lockKey); }
  } catch (e) {
    console.error(e);
    if (e instanceof OutOfCredits) return json(res, 503, { error: 'We are out of cards for now. Please check back soon.' });
    return json(res, 502, { error: 'X is being slow right now. Please try again.' });
  }
}
