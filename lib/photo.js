/** Copies a profile picture from X into the saved card. */
export async function photo(url, size) {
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
