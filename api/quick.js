// The quick ID: one profile lookup, so it is the fastest thing Mindcase can give us.
import * as store from '../lib/store.js';
import { run, Pending, OutOfCredits } from '../lib/mindcase.js';
import { quickId } from '../lib/score.js';
import { photo } from '../lib/photo.js';
import { cleanHandle, query, blocked, idKey, minuteFull, json } from '../lib/http.js';
const KEEP = 14 * 24 * 3600;

export default async function handler(req, res) {
  try {
    const q = query(req), handle = cleanHandle(q.get('h'));
    if (!handle) return json(res, 400, { error: 'Type an X handle, like @yourname.' });
    if (blocked(handle)) return json(res, 403, { error: 'This account asked not to be included.' });
    const saved = await store.get(idKey(handle));
    if (saved) return json(res, saved.id ? 200 : 404, saved.id ? { id: saved.id } : { error: saved.problem });
    if (req.method !== 'POST') return json(res, 405, { error: 'Use the button to make an ID.' });
    if (!process.env.MINDCASE_API_KEY) return json(res, 503, { error: 'This site is not connected to Mindcase yet.' });

    const key = handle.toLowerCase(), startKey = `start:id:${key}`, lockKey = `lock:id:${key}`;
    if (!(await store.claim(lockKey, 1, 35))) return json(res, 202, { working: true });
    try {
      let stamp = await store.get(startKey);
      if (!stamp) {
        if (await minuteFull(store, 1)) return json(res, 202, { working: true, line: true });
        const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
        if (await store.count(`ip:id:${ip}:${Math.floor(Date.now() / 36e5)}`, 3600) > Number(process.env.MAX_NEW_IDS_PER_IP_PER_HOUR || 300))
          return json(res, 429, { error: 'Lots of IDs from your network. Try again in an hour.' });
        if (await store.count(`day:id:${new Date().toISOString().slice(0, 10)}`, 90000) > Number(process.env.MAX_NEW_IDS_PER_DAY || 2000))
          return json(res, 429, { error: "Today's IDs are all gone. Come back tomorrow." });
        await store.count(`jobs:${Math.floor(Date.now() / 6e4)}`, 120, 1);
        stamp = String(Date.now());
        await store.set(startKey, stamp, 3600);
      }
      const t0 = Date.now(), profile = (await run('twitter/profiles', { inputs: [handle] }, { stamp, deadline: Date.now() + 25_000 }))[0];
      if (!profile) { await store.set(idKey(handle), { problem: 'We could not find that account. Check the spelling.' }, 3600); return json(res, 404, { error: 'We could not find that account. Check the spelling.' }); }
      const id = quickId(profile, handle);
      id.photo = profile.profilePicture ? await photo(profile.profilePicture, 400) : null;
      id.took = Date.now() - t0;
      await store.set(idKey(handle), { id }, KEEP);
      return json(res, 200, { id });
    } catch (e) {
      if (e instanceof Pending) return json(res, 202, { working: true });
      await store.drop(startKey);
      throw e;
    } finally { await store.drop(lockKey); }
  } catch (e) {
    console.error(e);
    if (e instanceof OutOfCredits) return json(res, 503, { error: 'We are out of IDs for now. Please check back soon.' });
    return json(res, 502, { error: 'X is being slow right now. Please try again.' });
  }
}
