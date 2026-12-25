// The page people land on from a shared link, with the card as its preview picture.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as store from '../lib/store.js';
import { cleanHandle, query, blocked, cardKey } from '../lib/http.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export default async function handler(req, res) {
  let html = await readFile(join(process.cwd(), 'public/index.html'), 'utf8');
  const handle = cleanHandle(query(req).get('h'));
  const card = handle && !blocked(handle) && (await store.get(cardKey(handle)).catch(() => null))?.card;
  if (card) {
    const host = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
    const fan = card.fan && !blocked(card.fan.handle) ? card.fan : null;
    const t = fan ? `@${card.handle}'s biggest fan is @${fan.handle}` : `@${card.handle} is a ${card.title}`;
    const img = `${host}/api/image?h=${encodeURIComponent(card.handle)}`;
    html = html.replace(/<!--og-->[\s\S]*?<!--\/og-->/, () => `<meta property="og:title" content="${esc(t)}"><meta property="og:description" content="Who is yours? Type your X handle and find out."><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(t)}"><meta name="twitter:image" content="${esc(img)}">`);
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=60' });
  res.end(html);
}
