// The page behind /c/name (the passport), /u/name (the challenge) and /i/name (the quick ID), each with its own preview picture.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { passportOpen } from '../lib/settings.js';
import * as store from '../lib/store.js';
import { cleanHandle, query, blocked, savedCard, idKey, visible } from '../lib/http.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export default async function handler(req, res) {
  let html = await readFile(join(process.cwd(), 'public/index.html'), 'utf8');
  const q = query(req), handle = cleanHandle(q.get('h')), locked = q.get('lock') === '1';
  const saved = handle && !blocked(handle) && await savedCard(store, handle).catch(() => null);
  const id = q.get('id') === '1' && handle && !blocked(handle) && (await store.get(idKey(handle)).catch(() => null))?.id;
  const meta = (t, d, img) => { html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, () => `<meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(t)}"><meta name="twitter:image" content="${esc(img)}">`); };
  const host = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  if (id) meta(`@${id.handle} is a ${id.title} on X`, 'Get your own quick X ID.', `${host}/api/image?id=1&h=${encodeURIComponent(id.handle)}&v=1`);
  else if (saved) {
    const card = visible(saved);
    const t = locked ? `Who is @${card.handle}'s biggest fan?` : card.fan ? `@${card.handle}'s biggest fan is @${card.fan.handle}` : `@${card.handle} was a ${card.title} on X in 2026`;
    const d = !passportOpen() ? 'Open it, then get your own X ID.' : locked ? `@${card.handle} found out. Now find yours.` : 'Open their 2026 passport, then get yours.';
    const img = `${host}/api/image?h=${encodeURIComponent(card.handle)}${locked ? '&lock=1' : ''}&v=8`;
    meta(t, d, img);
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=60' });
  res.end(html);
}
