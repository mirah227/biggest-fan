// Draws the card as a picture: wide for link previews, tall for saving.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from '@vercel/og';
import * as store from '../lib/store.js';
import { cleanHandle, query, blocked, cardKey, visible } from '../lib/http.js';

const font = f => readFile(join(process.cwd(), 'node_modules/@fontsource', f));
const el = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.length > 1 ? children : children[0] } });
const SITE = 'biggest-fan-ten.vercel.app';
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
  : letter([...p.handle][0].toUpperCase(), w, h, radius);
const letter = (t, w, h, radius) => el('div', { width: w, height: h, borderRadius: radius, background: WINE, color: PAPER, fontSize: Math.min(w, h) * 0.72, fontWeight: 500, alignItems: 'center', justifyContent: 'center' }, t);
const big = (text, size, extra) => el('div', { fontWeight: 500, letterSpacing: '-0.035em', lineHeight: 1.05, fontSize: size, ...extra }, text);
// Rough letter widths, so long handles never run off the picture.
const wideness = t => [...t].reduce((w, c) => w + (/[WMwm@]/.test(c) ? 0.93 : /[A-Z0-9_]/.test(c) ? 0.69 : 0.59), 0);
const fit = (text, width, max) => Math.min(max, Math.floor(width / wideness(text)));
const many = (c, one, more) => `${c} ${c === 1 ? one : more}`;
const facts = c => ({
  fan: c.fan, who: c.fan || c,
  over: c.fan ? `@${c.handle}'s biggest fan is` : `@${c.handle} goes into 2027 as a`,
  name: c.fan ? `@${c.fan.handle}` : c.title,
  marks: c.fan ? c.fan.replies : c.checked,
  count: c.fan ? `${many(c.fan.replies, 'reply', 'replies')}, fan score ${c.fan.score}` : `${many(c.checked, 'post', 'posts')} and still going`,
});

/** Wide picture for link previews. */
export function wide(card) {
  const f = facts(card);
  return el('div', { width: 1200, height: 630, background: INK, color: PAPER, fontFamily: 'Onest', fontWeight: 400 },
    face(f.who, 500, 630, 0),
    el('div', { flexDirection: 'column', justifyContent: 'space-between', width: 700, padding: '56px 56px 52px' },
      el('div', { flexDirection: 'column' },
        el('div', { fontSize: 32, color: SOFT }, f.over),
        big(f.name, f.fan ? fit(f.name, 588, 96) : 84, { marginTop: 12 }),
        el('div', { marginTop: 34 }, tally(f.marks, f.marks > 15 ? 58 : 80, HOT)),
        el('div', { fontSize: 32, marginTop: 20 }, f.count)),
      big(f.fan ? "Who's yours?" : 'What are you?', 48, { color: HOT })));
}
/** Wide picture for a challenge link: the answer stays hidden. */
export function locked(card) {
  return el('div', { width: 1200, height: 630, background: INK, color: PAPER, fontFamily: 'Onest', fontWeight: 400 },
    letter('?', 500, 630, 0),
    el('div', { flexDirection: 'column', justifyContent: 'space-between', width: 700, padding: '56px 56px 52px' },
      el('div', { flexDirection: 'column' },
        big('Who is', 84), big(`@${card.handle}'s`, fit(`@${card.handle}'s`, 588, 84), { color: HOT }), big('biggest fan?', 84)),
      el('div', { fontSize: 34 }, 'Open to see, then find yours.')));
}
/** Tall picture people save and post: the pass, with the rest of the top five. */
export function tall(card) {
  const f = facts(card), rest = (card.fans || []).slice(1);
  const row = (p, i) => el('div', { width: 385, alignItems: 'center', marginTop: 18 },
    el('div', { width: 34, fontSize: 28, fontWeight: 500, color: WINE }, String(i + 2)),
    face(p, 64, 64, 32),
    el('div', { flexDirection: 'column', marginLeft: 14 },
      el('div', { fontSize: fit(`@${p.handle}`, 262, 27), fontWeight: 500 }, `@${p.handle}`),
      el('div', { fontSize: 23 }, many(p.replies, 'reply', 'replies'))));
  return el('div', { width: 1080, height: 1350, background: INK, color: INK, fontFamily: 'Onest', fontWeight: 400, flexDirection: 'column', alignItems: 'center' },
    el('div', { width: 72, height: 76, background: HOT }),
    el('div', { width: 122, height: 34, borderRadius: 10, background: '#c9a9a0', marginTop: -4, marginBottom: -16 }),
    el('div', { flexDirection: 'column', alignItems: 'flex-start', width: 860, background: PAPER, borderRadius: 56, padding: '24px 40px 40px' },
      el('div', { width: 160, height: 18, borderRadius: 9, background: INK, alignSelf: 'center', marginBottom: 22 }),
      face(f.who, 780, rest.length ? 500 : 660, 24),
      el('div', { fontSize: 34, marginTop: 28 }, f.over),
      big(f.name, fit(f.name, 780, 92), { marginTop: 6, color: WINE }),
      el('div', { marginTop: 24 }, tally(f.marks, f.marks > 20 ? 54 : 66, '#c4203f')),
      el('div', { fontSize: 32, marginTop: 14 }, f.count),
      ...(rest.length ? [el('div', { flexWrap: 'wrap', justifyContent: 'space-between', width: 780, marginTop: 22, paddingTop: 6, borderTop: '2px solid #dcc3b8' }, ...rest.map(row))] : [])),
    el('div', { flexGrow: 1, alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 500 },
      el('div', { color: HOT, marginRight: 14 }, f.fan ? "Who's yours?" : 'What are you?'),
      el('div', { color: PAPER }, SITE)));
}
export async function render(card, kind) {
  const [plain, bold] = await Promise.all([400, 500].map(w => font(`onest/files/onest-latin-${w}-normal.woff`)));
  const up = kind === 'tall';
  const img = new ImageResponse({ tall, locked, wide }[kind](card), { width: up ? 1080 : 1200, height: up ? 1350 : 630, fonts: [{ name: 'Onest', data: plain, weight: 400 }, { name: 'Onest', data: bold, weight: 500 }] });
  return Buffer.from(await img.arrayBuffer());
}
export default async function handler(req, res) {
  try {
    const q = query(req), handle = cleanHandle(q.get('h'));
    const card = handle && !blocked(handle) && (await store.get(cardKey(handle)))?.card;
    if (!card) { res.writeHead(404); return res.end('No card'); }
    const png = await render(visible(card), q.get('save') ? 'tall' : q.get('lock') ? 'locked' : 'wide');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=3600', ...(q.get('save') ? { 'Content-Disposition': 'attachment; filename="biggest-fan.png"' } : {}) });
    res.end(png);
  } catch (e) { console.error(e); res.writeHead(500); res.end('Could not draw the card'); }
}
