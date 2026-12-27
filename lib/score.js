// All the card maths. No network here, so it is easy to test.
const n = v => Number(v) || 0;
const low = v => String(v || '').replace(/^@/, '').toLowerCase();
const BOTS = new Set(['grok', 'threadreaderapp', 'unrollthread', 'savetonotion', 'readwise', 'pikaso_me', 'getvideobot', 'savevidbot', 'memdotai', 'perplexity_ai', 'askperplexity', 'remindme_ofthis']);

export function split(rows, handle) {
  const mine = rows.filter(t => !t.author?.handle || low(t.author.handle) === low(handle));
  return {
    posts: mine.filter(t => !t.isReply && !t.retweetedTweetUrl),
    replies: mine.filter(t => t.isReply),
  };
}
export const pickThreads = (posts, max) =>
  posts.filter(p => n(p.replies) > 0 && p.tweetUrl).sort((a, b) => n(b.replies) - n(a.replies)).slice(0, max);

const clean = (v, max) => {
  const t = String(v || '').replace(/https?:\/\/\S+/g, '').replace(/^(\s*@\w+)+/, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const c = [...t];
  return c.length > max ? c.slice(0, max - 3).join('').trim() + '...' : t;
};
/** Keeps only rows from a search that really are replies to this person. */
export const repliesTo = (rows, handle) => rows.filter(r => r.isReply && low(r.replyToHandle) === low(handle));

/** Points: 10 for each reply, 5 for each different post, 5 for each different day. Tops out at 100. */
export const fanScore = (replies, posts, days) => Math.min(100, replies * 10 + posts * 5 + days * 5);

/** The top five. heard: reply rows, each with replyToTweetUrl saying which post it answered. */
export function findFans(heard, handle) {
  const people = new Map();
  heard.forEach(r => {
    const h = low(r.author?.handle);
    if (!h || h === low(handle) || BOTS.has(h) || r.isReply === false) return;
    const p = people.get(h) || { author: r.author, replies: 0, posts: new Set(), days: new Set(), first: null, likes: 0, said: [] };
    p.replies++; p.posts.add(r.replyToTweetUrl || r.tweetUrl); p.likes += n(r.likes);
    const when = Date.parse(r.postedDate || '');
    if (when) {
      const day = new Date(when).toISOString().slice(0, 10);
      p.days.add(day);
      if (!p.first || day < p.first) p.first = day;
    }
    if (/^https:\/\/(x|twitter)\.com\//.test(r.tweetUrl || '')) p.said.push({ url: r.tweetUrl, text: clean(r.tweetText, 90) || 'A picture or link', likes: n(r.likes) });
    people.set(h, p);
  });
  return [...people.values()].sort((a, b) =>
    b.replies - a.replies || b.posts.size - a.posts.size || b.days.size - a.days.size || b.likes - a.likes || low(a.author.handle).localeCompare(low(b.author.handle)))
    .slice(0, 5).map(f => ({
      handle: f.author.handle, name: f.author.name || f.author.handle, photo: f.author.photo || null,
      replies: f.replies, posts: f.posts.size, days: f.days.size, first: f.first,
      score: fanScore(f.replies, f.posts.size, f.days.size), outOf: people.size,
      proof: f.said.sort((a, b) => b.likes - a.likes).slice(0, 3).map(({ url, text }) => ({ url, text })),
    }));
}

export function bestPost(posts) {
  const s = p => n(p.likes) + 2 * n(p.retweets) + n(p.replies);
  const b = [...posts].sort((x, y) => s(y) - s(x))[0];
  if (!b) return null;
  const text = String(b.tweetText || '').replace(/https?:\/\/\S+/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const chars = [...text];
  return { text: chars.length > 150 ? chars.slice(0, 147).join('').trim() + '...' : text || 'A picture worth a thousand words', likes: n(b.likes), replies: n(b.replies), reposts: n(b.retweets), date: String(b.postedDate || '').slice(0, 10) || null, views: n(b.views), url: b.tweetUrl };
}

export function title(posts, replies) {
  const all = posts.length + replies.length;
  const likes = posts.map(p => n(p.likes)).sort((a, b) => a - b);
  const mid = likes[Math.floor(likes.length / 2)] || 0, top = likes.at(-1) || 0;
  const share = f => posts.length ? posts.filter(f).length / posts.length : 0;
  const sum = k => posts.reduce((a, p) => a + n(p[k]), 0);
  if (all >= 5 && replies.length / all > 0.6) return ['Certified Reply Guy', 'You live in other people\'s comments'];
  if (posts.length >= 5 && top >= 20 && top > 8 * Math.max(1, mid)) return ['Main Character', 'One post had everybody talking'];
  if (posts.length >= 5 && sum('replies') > sum('likes')) return ['Debate Starter', 'You post, they argue'];
  if (posts.length >= 5 && share(p => /\?/.test(p.tweetText || '')) > 0.4) return ['Question Master', 'The timeline is your search engine'];
  if (posts.length >= 5 && share(p => p.tweetMedia?.length) > 0.6) return ['Gallery Owner', 'You bring pictures, always'];
  if (posts.length >= 5 && share(p => p.isQuote) > 0.4) return ['Quote Commander', 'You always have something to add'];
  if (mid >= 100) return ['Timeline Royalty', 'You post, people gather'];
  if (posts.length >= 5 && share(p => (p.tweetText || '').length < 60) > 0.6) return ['Few Words Champion', 'Short posts, straight to the point'];
  if (posts.length >= 5 && share(p => (p.tweetText || '').length > 220) > 0.5) return ['Chief Storyteller', 'Nobody tells it like you do'];
  if (top < 10) return ['Hidden Gem', 'Early supporters will brag about this'];
  return ['Timeline Regular', 'It would not be the same without you'];
}

const safeZone = z => { try { return new Intl.DateTimeFormat('en', { timeZone: z || 'UTC' }).resolvedOptions().timeZone; } catch { return 'UTC'; } };
/** Which day and time they post, on their own clock. Null when there is too little to go on. */
export function habits(tweets, zone) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: safeZone(zone), weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
  const days = Array(7).fill(0), hours = Array(24).fill(0);
  let read = 0;
  for (const t of tweets) {
    const when = Date.parse(t.postedDate || '');
    if (!when) continue;
    const p = Object.fromEntries(f.formatToParts(when).map(x => [x.type, x.value]));
    days[['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday)]++; hours[Number(p.hour)]++; read++;
  }
  if (read < 8) return null;
  const around = hours.map((_, h) => hours[(h + 23) % 24] + 2 * hours[h] + hours[(h + 1) % 24]);
  return { days, hour: around.indexOf(Math.max(...around)), read, night: hours.slice(0, 5).reduce((a, b) => a + b, 0) };
}
/** One true, light-hearted line about their year. */
export function declare(tweets, posts, replies, habit, name) {
  const hits = re => tweets.filter(t => re.test(t.tweetText || '')).length, of = (c, all) => `${c} of the ${all} ${all === tweets.length ? 'posts and replies' : 'posts'} we read`;
  const gm = hits(/\b(gm|good morning)\b/i), laugh = hits(/😂|🤣|\blol\b|\blmao\b/i), ask = posts.filter(p => /\?/.test(p.tweetText || '')).length;
  if (gm >= 5) return `You said good morning in ${of(gm, tweets.length)}. The timeline has never missed a sunrise.`;
  if (habit && habit.night >= 8 && habit.night / habit.read >= 0.15) return `${habit.night} of the ${habit.read} posts and replies we read came between midnight and 5 in the morning. Please sleep.`;
  if (laugh >= 5 && laugh / tweets.length >= 0.1) return `You were laughing in ${of(laugh, tweets.length)}. Good year, then.`;
  if (name !== 'Question Master' && ask >= 5 && ask / posts.length >= 0.25) return `${of(ask, posts.length)} had a question in them. Did you get your answers?`;
  if (name !== 'Certified Reply Guy' && replies.length >= 10 && replies.length / tweets.length >= 0.5) return `${of(replies.length, tweets.length)} were replies. You keep other people's comments alive.`;
  return 'Nothing to declare. You kept it clean all year.';
}
const mostTalked = (replies, handle) => {
  const c = new Map();
  replies.forEach(r => { const h = low(r.replyToHandle); if (h && h !== low(handle) && !BOTS.has(h)) { const e = c.get(h) || { handle: r.replyToHandle.replace(/^@/, ''), times: 0 }; e.times++; c.set(h, e); } });
  const top = [...c.values()].sort((a, b) => b.times - a.times)[0];
  return top && top.times > 1 ? top.handle : null;
};

export function buildCard({ handle, rows, heard, profile, zone }) {
  const { posts, replies } = split(rows, handle);
  const a = rows.find(t => low(t.author?.handle) === low(handle))?.author;
  const [name, line] = title(posts, replies), own = [...posts, ...replies], habit = habits(own, zone);
  const others = heard.filter(r => { const h = low(r.author?.handle); return h && h !== low(handle) && !BOTS.has(h); });
  // How often they replied to each top fan, or null when we saw none of their replies at all.
  const back = h => replies.length ? replies.filter(r => low(r.replyToHandle) === low(h)).length : null;
  return {
    handle: a?.handle || profile?.username || handle,
    name: a?.name || profile?.displayName || handle,
    photo: a?.photo || profile?.profilePicture || null,
    fans: findFans(heard, handle).map(f => ({ ...f, back: back(f.handle) })),
    title: name, line,
    best: bestPost(posts),
    likes: posts.reduce((s, p) => s + n(p.likes), 0),
    views: posts.reduce((s, p) => s + n(p.views), 0),
    followers: profile?.followers == null ? null : n(profile.followers), joined: /^\d{4}-\d\d/.exec(profile?.accountCreated || '')?.[0] || null,
    habit, talk: mostTalked(replies, handle), declare: declare(own, posts, replies, habit, name),
    checked: posts.length + replies.length,
    heard: others.length,
  };
}

/** The quick ID: everything on it comes from one profile. */
export function quickId(p, handle, now = Date.now()) {
  const followers = n(p.followers), following = n(p.following), posts = n(p.tweets), born = Date.parse(p.accountCreated || '');
  const days = born ? Math.max(1, (now - born) / 864e5) : null, perDay = days ? posts / days : 0, years = days ? days / 365.25 : 0;
  const pick = [
    [days && days < 90, 'Fresh Arrival', 'The welcome mat is still out'],
    [posts < 50, 'Silent Observer', 'You see everything and say nothing'],
    [perDay >= 50, 'Professional Yapper', 'The timeline never gets a break'],
    [followers >= 100000, 'Main Character', 'Everybody knows when you post'],
    [perDay >= 15, 'Timeline Landlord', 'You basically live here'],
    [followers >= 1000 && followers >= 5 * following, 'Local Celebrity', 'They follow you more than you follow them'],
    [following >= 500 && following >= 3 * followers, 'Serial Follower', 'You never met an account you did not like'],
    [followers >= 100 && Math.abs(followers - following) <= 0.12 * Math.max(followers, following), 'Fair Trader', 'You follow back, and it shows'],
    [years >= 10, 'X Elder', 'You were here when it was still a bird'],
    [years >= 5, 'Seasoned Resident', 'You have seen every kind of drama'],
    [true, 'Rising Voice', 'Small steps, loud posts'],
  ].find(x => x[0]);
  return { handle: p.username || handle, name: String(p.displayName || p.username || handle).slice(0, 50), photo: null, followers, following, posts,
    perDay: days ? Math.round(perDay * 10) / 10 : null, joined: born ? new Date(born).toISOString().slice(0, 7) : null, title: pick[1], line: pick[2] };
}
