// Draws the passport as a picture: wide for link previews, tall for saving.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from '@vercel/og';
import { passportOpen } from '../lib/settings.js';
import * as store from '../lib/store.js';
import { cleanHandle, query, blocked, savedCard, idKey, visible } from '../lib/http.js';
import { COVER, STAMP, LINES } from '../lib/art.js';

const font = f => readFile(join(process.cwd(), 'node_modules/@fontsource', f));
const el = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.length > 1 ? children : children[0] } });
const SITE = 'biggest-fan-ten.vercel.app';
const INK = '#2b0611', PAPER = '#f8ece4', HOT = '#ff6a55', WINE = '#7d1433', RED = '#c4203f', LEATHER = '#450a1d';

const face = (p, w, h, radius) => p.photo
  ? { type: 'img', props: { src: p.photo, width: w, height: h, style: { objectFit: 'cover', borderRadius: radius } } }
  : letter([...p.handle][0].toUpperCase(), w, h, radius);
const letter = (t, w, h, radius) => el('div', { width: w, height: h, borderRadius: radius, background: WINE, color: PAPER, fontSize: Math.min(w, h) * 0.72, fontWeight: 500, alignItems: 'center', justifyContent: 'center' }, t);
const big = (text, size, extra) => el('div', { fontWeight: 500, letterSpacing: '-0.035em', lineHeight: 1.05, fontSize: size, ...extra }, text);
// Rough letter widths, so long handles never run off the picture.
const wideness = t => [...t].reduce((w, c) => w + (/[WMwm@]/.test(c) ? 0.93 : /[A-Z0-9_]/.test(c) ? 0.69 : 0.59), 0);
const fit = (text, width, max) => Math.min(max, Math.floor(width / wideness(text)));
const sheet = (style, ...children) => el('div', { background: PAPER, color: INK, position: 'relative', overflow: 'hidden', ...style }, ...children);
const pic = (src, width, height, style) => ({ type: 'img', props: { src, width, height, style: { ...style } } });
const page = { width: '100%', height: '100%', fontFamily: 'Onest', fontWeight: 400 };
// The rubber stamp, with the score printed in the middle.
const stamp = (score, size, style) => el('div', { position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center', ...style },
  pic(STAMP, size, size, { position: 'absolute', left: 0, top: 0 }),
  el('div', { flexDirection: 'column', alignItems: 'center', color: RED, transform: 'rotate(-13deg)', fontWeight: 500 },
    el('div', { fontSize: size * 0.25, lineHeight: 1, letterSpacing: '-0.03em' }, String(score)), el('div', { fontSize: size * 0.078, marginTop: size * 0.015 }, 'fan score')));
const invite = (size, style) => el('div', { fontSize: size, fontWeight: 500, ...style }, el('div', { color: HOT, marginRight: size * 0.35 }, passportOpen() ? 'Get your passport:' : 'Get your X ID:'), el('div', { color: PAPER }, SITE));

/** Wide picture for link previews: the passport lying open. */
export function wide(card) {
  const f = card.fan, n = f ? `@${f.handle}` : card.title;
  return el('div', { ...page, background: LEATHER, padding: 22 },
    sheet({ width: 578, height: 586, borderRadius: '22px 4px 4px 22px', padding: 34 }, pic(LINES, 578, 867, { position: 'absolute', left: 0, top: -160 }),
      face(f || card, 510, 518, 16), ...(f ? [stamp(f.score, 270, { right: 8, bottom: 8 })] : [])),
    el('div', { width: 3, height: 586, background: '#cda79f' }),
    sheet({ width: 575, height: 586, borderRadius: '4px 22px 22px 4px', padding: '44px 40px 40px', flexDirection: 'column', justifyContent: 'space-between' }, pic(LINES, 575, 862, { position: 'absolute', left: 0, top: -230 }),
      el('div', { flexDirection: 'column' },
        el('div', { fontSize: 31 }, f ? `@${card.handle}'s biggest fan is` : `@${card.handle}'s 2026 on X`),
        big(n, fit(n, 490, 84), { marginTop: 10, color: WINE }),
        ...(f ? [el('div', { fontSize: 25, color: '#6d3a47', marginTop: 40 }, `@${card.handle} is known on X as`), big(card.title, fit(card.title, 490, 46), { marginTop: 6 })] : [el('div', { fontSize: 30, marginTop: 22 }, `${card.line}.`)])),
      el('div', { flexDirection: 'column', fontWeight: 500, fontSize: 31 }, el('div', { color: RED }, passportOpen() ? "Who's yours?" : 'See the whole passport.'), el('div', {}, passportOpen() ? 'Get your 2026 passport.' : 'Open it, then get your X ID.'))));
}
const closed = lines => el('div', { ...page, background: INK, color: PAPER },
  pic(COVER, 440, 623, { position: 'absolute', left: 84, top: 70, borderRadius: '6px 24px 24px 6px', transform: 'rotate(-4deg)' }),
  el('div', { position: 'absolute', left: 600, top: 0, width: 560, height: 630, flexDirection: 'column', justifyContent: 'center' }, ...lines));
/** Wide picture for a challenge link: the answer stays hidden. */
export const locked = card => closed([big('Who is', 78), big(`@${card.handle}'s`, fit(`@${card.handle}'s`, 540, 78), { color: HOT }), big('biggest fan?', 78), el('div', { fontSize: 31, marginTop: 30 }, passportOpen() ? 'Open to see, then find yours.' : 'Open to see the answer.')]);
/** Wide picture for the site's own link. */
export const home = () => closed([big('Your year', 88), big('on X, as a', 88), big('passport', 88, { color: HOT }), el('div', { fontSize: 31, marginTop: 30 }, 'See who your biggest fan is.')]);
const short = v => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(v || 0);
/** The quick ID card, used for its link preview and for saving. */
export function id(c) {
  const fact = (l, v) => el('div', { flexDirection: 'column', width: 190, marginTop: 24 }, el('div', { fontSize: 22, color: '#6d3a47' }, l), el('div', { fontSize: 32, fontWeight: 500 }, v));
  const joined = c.joined && new Date(c.joined + '-15T12:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return el('div', { ...page, background: LEATHER, flexDirection: 'column', alignItems: 'center' },
    sheet({ marginTop: 34, width: 1110, height: 500, borderRadius: 34, padding: 40 }, pic(LINES, 1110, 1665, { position: 'absolute', left: 0, top: -760 }),
      face(c, 336, 420, 18),
      el('div', { flexDirection: 'column', marginLeft: 42, width: 650 },
        el('div', { fontSize: 28 }, `@${c.handle}`), big(c.title, fit(c.title, 640, 76), { marginTop: 6, color: WINE }), el('div', { fontSize: 28, marginTop: 12 }, `${c.line}.`),
        el('div', { flexWrap: 'wrap', marginTop: 12 }, fact('Followers', short(c.followers)), fact('Following', short(c.following)), fact('Posts', short(c.posts)), ...(joined ? [fact('On X since', joined)] : []), ...(c.perDay != null ? [fact('Posts a day', short(c.perDay))] : [])))),
    el('div', { fontSize: 31, fontWeight: 500, marginTop: 22 }, el('div', { color: HOT, marginRight: 12 }, 'Get your X ID:'), el('div', { color: PAPER }, SITE)));
}
/** Wide picture for the site's own link while the quick ID leads. */
export const homeId = () => el('div', { ...page, background: LEATHER, flexDirection: 'column', alignItems: 'center' },
  sheet({ marginTop: 34, width: 1110, height: 500, borderRadius: 34, padding: 40, alignItems: 'center' }, pic(LINES, 1110, 1665, { position: 'absolute', left: 0, top: -760 }),
    letter('?', 336, 420, 18),
    el('div', { flexDirection: 'column', marginLeft: 48, width: 640 }, big("What's your", 104, { color: WINE }), big('X ID?', 104, { color: WINE }), el('div', { fontSize: 34, marginTop: 24, lineHeight: 1.35 }, 'Type your handle and find out who you are on X.'))),
  el('div', { fontSize: 31, fontWeight: 500, marginTop: 22 }, el('div', { color: HOT, marginRight: 12 }, 'Get yours:'), el('div', { color: PAPER }, SITE)));
/** Tall picture people save and post. It names the fans but never says how many replies they sent. */
export function tall(card) {
  const f = card.fan, rest = (card.fans || []).slice(1), n = f ? `@${f.handle}` : card.title;
  const row = (p, i) => el('div', { width: 325, alignItems: 'center', marginTop: 20 }, face(p, 68, 68, 34),
    el('div', { marginLeft: 14, fontSize: fit(`@${p.handle}`, 232, 28), fontWeight: 500 }, `@${p.handle}`));
  return el('div', { ...page, background: LEATHER, flexDirection: 'column', alignItems: 'center' },
    pic(COVER, 780, 1105, { position: 'absolute', left: 172, top: 78, borderRadius: '10px 40px 40px 10px', transform: 'rotate(5deg)' }),
    sheet({ position: 'absolute', left: 146, top: 70, width: 780, height: 1120, borderRadius: '10px 38px 38px 10px', padding: '46px 50px 44px', flexDirection: 'column' }, pic(LINES, 780, 1170, { position: 'absolute', left: 0, top: 0 }),
      el('div', { fontSize: 36 }, f ? `@${card.handle}'s biggest fan is` : `@${card.handle}'s 2026 on X`),
      big(n, fit(n, 670, 104), { marginTop: 6, color: WINE }),
      ...(f ? [] : [el('div', { fontSize: 36, marginTop: 12 }, `${card.line}.`)]),
      el('div', { marginTop: 28, flexGrow: 1, position: 'relative' }, face(f || card, f ? 470 : 680, rest.length ? 610 : f ? 800 : 740, 16), ...(f ? [stamp(f.score, 360, { right: -36, bottom: rest.length ? -8 : 10 })] : [])),
      ...(rest.length ? [el('div', { flexWrap: 'wrap', justifyContent: 'space-between', width: 680, paddingTop: 6, borderTop: '2px solid #cda79f' }, ...rest.map(row))] : [])),
    invite(38, { position: 'absolute', left: 0, bottom: 62, width: 1080, justifyContent: 'center' }));
}
export async function render(card, kind) {
  const [plain, bold] = await Promise.all([400, 500].map(w => font(`onest/files/onest-latin-${w}-normal.woff`)));
  const up = kind === 'tall';
  const img = new ImageResponse({ tall, locked, wide, home, id, homeId }[kind](card), { width: up ? 1080 : 1200, height: up ? 1350 : 630, fonts: [{ name: 'Onest', data: plain, weight: 400 }, { name: 'Onest', data: bold, weight: 500 }] });
  return Buffer.from(await img.arrayBuffer());
}
export default async function handler(req, res) {
  try {
    const q = query(req), handle = cleanHandle(q.get('h'));
    const front = q.get('home') === '1', quick = q.get('id') === '1', open = !front && handle && !blocked(handle);
    const card = open && (quick ? (await store.get(idKey(handle)))?.id : await savedCard(store, handle));
    if (!card && !front) { res.writeHead(404); return res.end('No card'); }
    const png = await render(front ? null : quick ? card : visible(card), front ? (passportOpen() ? 'home' : 'homeId') : quick ? 'id' : q.get('save') ? 'tall' : q.get('lock') ? 'locked' : 'wide');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, s-maxage=3600', ...(q.get('save') ? { 'Content-Disposition': 'attachment; filename="' + (quick ? 'x-id' : 'x-passport-2026') + '.png"' } : {}) });
    res.end(png);
  } catch (e) { console.error(e); res.writeHead(500); res.end('Could not draw the card'); }
}
