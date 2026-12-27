# Biggest Fan

Your year on X, as a passport. Type an X handle and get a 2026 passport to flip through: an ID page with a funny title, the busiest day and time, the person who replies most, the rest of the top five, and a post people loved. Then post it, save the picture, or send a challenge link (`/u/handle`) that hides the answer. Links to the older fan cards still work. Built on the Mindcase X APIs for Break the Feed.

**Quick X ID** (`/api/quick`, shared at `/i/handle`) reads one profile only, so it takes about 10 seconds and costs $0.0005. Its limits are `MAX_NEW_IDS_PER_DAY` (2000) and `MAX_NEW_IDS_PER_IP_PER_HOUR` (300, because many phones share one address).

**The full passport is paused** to save credits. The page keeps its normal design with the passport button switched off. The switch is in `lib/settings.js` and `public/index.html`; both must say the same. Saved passports still open.

## Put it online
1. Import this GitHub repo at vercel.com. Leave the build settings as they are.
2. In the Vercel project, add an Upstash Redis store. It keeps finished cards, so repeat visits cost nothing and shared links show a picture. It is required.
3. Under Settings, Environment Variables, add `MINDCASE_API_KEY` with your key from the Mindcase console.
4. Redeploy, then test your own handle.
5. The Mindcase badge is already in `public/index.html`. It counts someone when their check starts and again when their card appears.

## Cost
Each new passport reads up to 25 posts from each quarter of 2026, 40 replies and one profile: 6 Mindcase jobs, about 4 cents. If the reply search finds nothing it looks under four posts, up to 2 cents more. Limits protect the credits: 150 new passports a day in total and 20 an hour from one network. Change them with `MAX_NEW_CARDS_PER_DAY` and `MAX_NEW_CARDS_PER_IP_PER_HOUR`. Mindcase starts at most 60 jobs a minute, so after 9 new passports in a minute people wait in line. If someone asks not to appear, add their handle to `BLOCKED_HANDLES`.

## Run it on a computer
Copy `.env.example` to `.env`, add your key, then run `npm install` and `npm run dev`. `npm test` runs the checks without using credits.
