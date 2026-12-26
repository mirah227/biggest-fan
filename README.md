# Biggest Fan

Type an X handle and get a card with that person's biggest fan (whoever replies most across their recent posts), a funny title and their best recent post. It also shows the top five fans, a fan score, whether they reply back, and a challenge link (`/u/handle`) that hides the answer. Accounts with no replies get a recap card instead. Built on the Mindcase X APIs for Break the Feed.

## Put it online
1. Import this GitHub repo at vercel.com. Leave the build settings as they are.
2. In the Vercel project, add an Upstash Redis store. It keeps finished cards, so repeat visits cost nothing and shared links show a picture. It is required.
3. Under Settings, Environment Variables, add `MINDCASE_API_KEY` with your key from the Mindcase console.
4. Redeploy, then test your own handle.
5. Copy the badge code from the Break the Feed page and paste it where `public/index.html` says `MINDCASE BADGE`. Users only count after the badge is there.

## Cost
Each new card reads up to 20 posts and 40 replies, about 2 cents. If the reply search finds nothing it looks under four posts, up to 2 cents more. Two limits protect the credits: 300 new cards a day in total and 20 an hour from one network. Change them with `MAX_NEW_CARDS_PER_DAY` and `MAX_NEW_CARDS_PER_IP_PER_HOUR`. If someone asks not to appear, add their handle to `BLOCKED_HANDLES`.

## Run it on a computer
Copy `.env.example` to `.env`, add your key, then run `npm install` and `npm run dev`. `npm test` runs the checks without using credits.
