// Draws the card as a picture: wide for link previews, tall for saving.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from '@vercel/og';
import * as store from '../lib/store.js';
import { cleanHandle, query, blocked, cardKey } from '../lib/http.js';

const font = f => readFile(join(process.cwd(), 'node_modules/@fontsource', f));
const el = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.length > 1 ? children : children[0] } });
const INK = '#2b0611', PAPER = '#f8ece4', HOT = '#ff6a55', SOFT = '#dcb9b6', WINE = '#7d1433';

function tally(count, height, color) {
  const k = Math.min(count, 30); let x = 6, d = '';
  for (let i = 0; i < k; i++) {
    if (i % 5 === 4) { d += `M${x - 62} 36L${x - 4} 10`; x += 16; }
    else { d += `M${x + i % 3} 4L${x - (i * 7) % 4} 42`; x += 14; }
  }
  const w = Math.round(x * height / 46);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${x} 46"><path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round"/></svg>`;
  return { type: 'img', props: { src: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'), width: w, height } };
}
const face = (p, w, h, radius) => p.photo
  ? { type: 'img', props: { src: p.photo, width: w, height: h, style: { objectFit: 'cover', borderRadius: radius } } }
  : el('div', { width: w, height: h, borderRadius: radius, background: WINE, color: PAPER, fontSize: Math.min(w, h) * 0.72, fontFamily: 'Dafoe', alignItems: 'center', justifyContent: 'center' }, [...p.handle][0].toUpperCase());
const big = (text, size, extra) => el('div', { fontFamily: 'Dafoe', lineHeight: 1.05, fontSize: size, ...extra }, text);
const facts = c => ({
  fan: c.fan, who: c.fan || c,
  over: c.fan ? `@${c.handle}'s biggest fan is` : `@${c.handle} goes into 2027 as a`,
  name: c.fan ? `@${c.fan.handle}` : c.title,
  marks: c.fan ? c.fan.replies : c.checked,
  count: c.fan ? `${c.fan.replies} ${c.fan.replies === 1 ? 'reply' : 'replies'} on recent posts` : `${c.checked} ${c.checked === 1 ? 'post' : 'posts'} and still going`,
});

/** Wide picture for link previews. */
export function wide(card) {
  const f = facts(card);
  return el('div', { width: 1200, height: 630, background: INK, color: PAPER, fontFamily: 'Archivo', fontWeight: 500 },
    face(f.who, 500, 630, 0),
    el('div', { flexDirection: 'column', justifyContent: 'space-between', width: 700, padding: '56px 56px 52px' },
      el('div', { flexDirection: 'column' },
        el('div', { fontSize: 32, color: SOFT }, f.over),
        big(f.name, f.name.length > 13 ? 92 : 118, { marginTop: 10 }),
        el('div', { marginTop: 30 }, tally(f.marks, f.marks > 15 ? 58 : 80, HOT)),
        el('div', { fontSize: 32, marginTop: 20 }, f.count)),
      big(f.fan ? "Who's yours?" : 'What are you?', 62, { color: HOT })));
}
/** Tall picture people save and post: the pass itself. */
export function tall(card) {
  const f = facts(card);
  return el('div', { width: 1080, height: 1350, background: INK, color: INK, fontFamily: 'Archivo', fontWeight: 500, flexDirection: 'column', alignItems: 'center' },
    el('div', { width: 72, height: 96, background: HOT }),
    el('div', { width: 122, height: 34, borderRadius: 10, background: '#c9a9a0', marginTop: -4, marginBottom: -16 }),
    el('div', { flexDirection: 'column', alignItems: 'flex-start', width: 800, background: PAPER, borderRadius: 56, padding: '24px 40px 44px' },
      el('div', { width: 160, height: 18, borderRadius: 9, background: INK, alignSelf: 'center', marginBottom: 22 }),
      face(f.who, 720, 620, 24),
      el('div', { fontSize: 34, marginTop: 32 }, f.over),
      big(f.name, f.name.length > 13 ? 92 : 122, { marginTop: 6, color: WINE }),
      el('div', { marginTop: 32 }, tally(f.marks, f.marks > 20 ? 60 : 76, '#c4203f')),
      el('div', { fontSize: 32, marginTop: 18 }, f.count)));
}
export async function render(card, portrait) {
  const [plain, script] = await Promise.all(['archivo/files/archivo-latin-500-normal.woff', 'mr-dafoe/files/mr-dafoe-latin-400-normal.woff'].map(font));
  const img = new ImageResponse(portrait ? tall(card) : wide(card), { width: portrait ? 1080 : 1200, height: portrait ? 1350 : 630, fonts: [{ name: 'Archivo', data: plain, weight: 500 }, { name: 'Dafoe', data: script, weight: 400 }] });
  return Buffer.from(await img.arrayBuffer());
}
export default async function handler(req, res) {
  try {
    const q = query(req), handle = cleanHandle(q.get('h'));
    const card = handle && !blocked(handle) && (await store.get(cardKey(handle)))?.card;
    if (!card) { res.writeHead(404); return res.end('No card'); }
    if (card.fan && blocked(card.fan.handle)) card.fan = null;
    const png = await render(card, Boolean(q.get('save')));
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=3600', ...(q.get('save') ? { 'Content-Disposition': 'attachment; filename="biggest-fan.png"' } : {}) });
    res.end(png);
  } catch (e) { console.error(e); res.writeHead(500); res.end('Could not draw the card'); }
}
