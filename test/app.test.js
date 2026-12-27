import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import { habits, quickId } from '../lib/score.js';

// A stand-in for Mindcase that answers in its documented format.
let calls = [], slow = 0, broke = false;
const who = h => ({ handle: h, name: h, photo: null });
const fake = createServer(async (req, res) => {
  let b = ''; for await (const c of req) b += c;
  const send = (s, j) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  if (req.url.includes('/jobs/')) return send(200, slow-- > 1 ? { status: 'running' } : { status: 'completed', data: tweets('slowone') });
  const p = JSON.parse(b).params; calls.push([req.url.split('?')[0], p, req.headers['idempotency-key']]);
  if (broke) return send(402, { error: { code: 'insufficient', message: 'x' } });
  if (req.url.includes('/profiles/')) return send(200, { job_id: 'p', status: 'completed', data: p.inputs[0] === 'ghost' ? [] : [{ username: p.inputs[0], displayName: 'Mirah A', followers: 1908, accountCreated: '2024-10-23T09:11:19Z' }] });
  if (req.url.includes('/replies/')) return send(200, { job_id: 'r', status: 'completed', data: [
    { isReply: true, likes: 1, author: who('grok') }, { isReply: true, likes: 900, author: who('oneoff' + p.conversation_id.at(-1)) },
    { isReply: true, likes: 0, author: who('LoyalOne'), tweetUrl: 'https://x.com/LoyalOne/status/9', tweetText: '@mirah so true https://t.co/a' }, { isReply: true, author: who('mirah') }, { isReply: false, author: who('nobody') }] });
  if (p.query) {
    if (p.query !== 'to:mirah -from:mirah') return send(200, { job_id: 's', status: 'completed', data: [] });
    const say = (h, i, to = 'mirah') => ({ isReply: true, replyToHandle: to, replyToTweetUrl: 'https://x.com/mirah/status/' + i, tweetUrl: `https://x.com/${h}/status/${i}`, tweetText: '@mirah so true https://t.co/a', postedDate: `2026-12-0${i}T10:00:00Z`, author: who(h) });
    return send(200, { job_id: 's', status: 'completed', data: [say('LoyalOne', 1), say('LoyalOne', 2), say('LoyalOne', 3), say('LoyalOne', 9), ...[4, 4, 4].map(i => say('chatty', i)), ...[5, 6, 7, 8, 9].map(i => say('stranger', i, 'someoneelse'))] });
  }
  if (p.inputs === 'ghost') return send(200, { job_id: 't', status: 'completed', data: [] });
  if (p.inputs === 'slowone') { slow = 2; return send(200, { job_id: 'j', status: 'running' }); }
  send(200, { job_id: 't', status: 'completed', data: tweets(p.inputs) });
});
const tweets = h => Array.from({ length: 6 }, (_, i) => ({ tweetUrl: `https://x.com/${h}/status/${i}`, tweetText: `Post ${i} &amp; more https://t.co/x`, likes: i * 3, replies: h === 'quiet' ? 0 : i, retweets: 0, views: 10, isReply: false, author: who(h), postedDate: `2026-06-${String(2 + i * 7).padStart(2, '0')}T20:10:00Z` }));

await new Promise(r => fake.listen(0, r));
process.env.PASSPORTS = 'on';
process.env.MINDCASE_API_URL = `http://localhost:${fake.address().port}`;
process.env.MINDCASE_API_KEY = 'test'; process.env.MAX_NEW_CARDS_PER_IP_PER_HOUR = '8';
const card = (await import('../api/card.js')).default, share = (await import('../api/share.js')).default, image = (await import('../api/image.js')).default;
const hit = (fn, url, method = 'POST') => new Promise(done => {
  const r = {}; fn({ url, method, headers: { host: 'site.test' }, socket: {} }, { writeHead: (s, h) => Object.assign(r, { status: s, headers: h }), end: b => done({ ...r, body: b }) });
});
const get = async (h, m) => { const r = await hit(card, '/api/card?h=' + encodeURIComponent(h), m); return { status: r.status, ...JSON.parse(r.body) }; };

test('finds the person who replies across the most posts', async () => {
  const r = await get('@mirah');
  assert.equal(r.status, 200); assert.equal(r.card.fan.handle, 'LoyalOne'); assert.equal(r.card.fan.replies, 4);
  assert.deepEqual(r.card.fan.proof[0], { url: 'https://x.com/LoyalOne/status/1', text: 'so true' });
  assert.equal(r.card.best.text, 'Post 5 & more'); assert.equal(calls.length, 6);
  assert.deepEqual(calls.filter(c => c[1].inputs === 'mirah').map(c => c[1].dateFrom), ['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']);
  assert.equal(r.card.checked, 6); // the same post seen twice counts once
  assert.deepEqual([r.card.followers, r.card.joined, r.card.name], [1908, '2024-10', 'mirah']);
});
test('top fans, receipts and reply back', async () => {
  const { card: c } = await get('mirah');
  assert.deepEqual(c.fans.map(f => f.handle), ['LoyalOne', 'chatty']);
  assert.deepEqual([c.fan.days, c.fan.first, c.fan.score], [4, '2026-12-01', 80]);
  assert.equal(c.fan.back, null); // none of their own replies were seen, so we do not judge
});
test('someone who opts out disappears and the next fan moves up', async () => {
  process.env.BLOCKED_HANDLES = 'loyalone'; const r = await get('mirah'); process.env.BLOCKED_HANDLES = '';
  assert.equal(r.card.fan.handle, 'chatty'); assert.doesNotMatch(JSON.stringify(r.card), /LoyalOne/);
});
test('challenge link keeps the answer hidden', async () => {
  const s = await hit(share, '/api/share?lock=1&h=mirah', 'GET');
  assert.match(s.body, /Who is @mirah&#39;s biggest fan/); assert.match(s.body, /lock=1/); assert.doesNotMatch(s.body, /LoyalOne/);
});
test('looks under posts when the search is empty', async () => { const r = await get('olduser'); assert.equal(r.card.fan.handle, 'LoyalOne'); assert.equal(r.card.fan.posts, 4); });
test('a repeat visit costs nothing', async () => { calls = []; await get('MIRAH'); assert.equal(calls.length, 0); });
test('a small account gets the other card', async () => { const r = await get('quiet'); assert.equal(r.card.fan, null); assert.ok(r.card.title); assert.ok(r.card.best); });
test('waits for a slow job', async () => { const r = await get('slowone'); assert.equal(r.status, 200); });
test('missing account and bad handle', async () => { assert.equal((await get('ghost')).status, 404); assert.equal((await get('no spaces!')).status, 400); });
test('opening a link never spends credits', async () => { calls = []; assert.equal((await get('fresh', 'GET')).status, 405); assert.equal(calls.length, 0); });
test('empty balance shows a clear message', async () => { broke = true; const r = await get('poor'); broke = false; assert.equal(r.status, 503); assert.match(r.error, /out of passports/); });
test('shared page and picture', async () => {
  const s = await hit(share, '/api/share?h=mirah', 'GET'); assert.match(s.body, /biggest fan is @LoyalOne/); assert.match(s.body, /site\.test\/api\/image\?h=mirah/);
  for (const h of ['mirah', 'quiet', 'mirah&save=1', 'quiet&save=1', 'mirah&lock=1', '&home=1']) { const i = await hit(image, '/api/image?h=' + h, 'GET'); assert.equal(i.status, 200); await writeFile(`/tmp/${h}.png`, i.body); }
});
test('links to older fan cards still open', async () => {
  const store = await import('../lib/store.js'), f = { handle: 'oldfan', replies: 2, score: 40, photo: null };
  await store.set('card:v5:veteran', { card: { handle: 'veteran', title: 'Hidden Gem', line: 'Early', fans: [f], fan: f, checked: 9 } }, 60);
  const r = await hit(card, '/api/card?saved=1&h=veteran', 'GET'); assert.equal(JSON.parse(r.body).card.fan.handle, 'oldfan');
  assert.match((await hit(share, '/api/share?h=veteran', 'GET')).body, /biggest fan is @oldfan/); assert.equal((await hit(image, '/api/image?save=1&h=veteran', 'GET')).status, 200);
});
test('busiest day follows the local clock and needs enough posts', () => {
  const late = Array.from({ length: 9 }, (_, i) => ({ postedDate: `2026-12-22T23:${10 + i}:00Z`, tweetText: 'x' }));
  const h = habits(late, 'Africa/Lagos'); assert.equal(h.days[2], 9); assert.equal(h.hour, 0); // Tuesday 11pm UTC is Wednesday midnight in Lagos
  assert.equal(habits(late, 'not/a-zone').days[1], 9); assert.equal(habits(late.slice(3), 'UTC'), null);
});
test('people wait in line when too many start at once', async () => {
  const store = await import('../lib/store.js'), key = () => `jobs:${Math.floor(Date.now() / 6e4)}`;
  await store.set(key(), 54, 60); calls = []; const r = await get('patient'); await store.drop(key());
  assert.equal(r.status, 202); assert.equal(r.line, true); assert.equal(calls.length, 0);
});
test('one network cannot drain the credits', async () => { const store = await import('../lib/store.js'); let last; for (let i = 0; i < 9; i++) { await store.drop(`jobs:${Math.floor(Date.now() / 6e4)}`); last = await get('user' + i); } assert.equal(last.status, 429); });
test.after(() => fake.close());
test('quick ID needs one lookup, is saved, and has its own page and picture', async () => {
  const quick = (await import('../api/quick.js')).default, store = await import('../lib/store.js'); await store.drop(`jobs:${Math.floor(Date.now() / 6e4)}`);
  calls = []; let r = await hit(quick, '/api/quick?h=speedy'); assert.equal(r.status, 200, r.body); const id = JSON.parse(r.body).id;
  assert.equal(calls.length, 1); assert.deepEqual([id.handle, id.followers, id.joined], ['speedy', 1908, '2024-10']); assert.ok(id.title);
  await hit(quick, '/api/quick?h=speedy'); assert.equal(calls.length, 1);
  assert.equal((await hit(quick, '/api/quick?h=nobodyyet', 'GET')).status, 405); assert.equal((await hit(quick, '/api/quick?h=ghost')).status, 404);
  assert.match((await hit(share, '/api/share?id=1&h=speedy', 'GET')).body, /@speedy is a/); assert.equal((await hit(image, '/api/image?id=1&h=speedy', 'GET')).status, 200);
  assert.equal((await hit(image, '/api/image?id=1&h=mirah', 'GET')).status, 404);
});
test('quick ID titles', () => {
  const now = Date.parse('2026-12-27'), t = p => quickId(p, 'x', now).title;
  assert.equal(t({ followers: 10, following: 20, tweets: 100, accountCreated: '2026-12-01T00:00:00Z' }), 'Fresh Arrival');
  assert.equal(t({ followers: 1908, following: 300, tweets: 4084, accountCreated: '2024-10-23T00:00:00Z' }), 'Local Celebrity');
  assert.equal(t({ followers: 200, following: 210, tweets: 900, accountCreated: '2024-10-23T00:00:00Z' }), 'Fair Trader');
  assert.equal(t({}), 'Silent Observer');
});
test('the passport switch', async () => {
  const { PASSPORT } = await import('../lib/settings.js'), { readFile } = await import('node:fs/promises');
  assert.match(await readFile('public/index.html', 'utf8'), new RegExp(`const PASSPORT=${PASSPORT};`));
  process.env.PASSPORTS = 'off'; calls = [];
  assert.equal((await get('someonenew')).status, 403); assert.equal(calls.length, 0);
  assert.equal((await get('mirah')).status, 200); // already made, still opens
  assert.equal((await hit(image, '/api/image?home=1', 'GET')).status, 200); process.env.PASSPORTS = 'on';
});
