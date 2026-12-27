// Runs the site on your computer: npm run dev, then open http://localhost:3000
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
try { process.loadEnvFile('.env'); } catch {}
const [card, share, image, quick] = await Promise.all(['card', 'share', 'image', 'quick'].map(n => import(`./api/${n}.js`).then(m => m.default)));
const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/card') return card(req, res);
  if (path === '/api/quick') return quick(req, res);
  if (path === '/api/image') return image(req, res);
  if (path.startsWith('/c/')) { req.url = '/api/share?h=' + path.slice(3); return share(req, res); }
  if (path.startsWith('/u/')) { req.url = '/api/share?lock=1&h=' + path.slice(3); return share(req, res); }
  if (path.startsWith('/i/')) { req.url = '/api/share?id=1&h=' + path.slice(3); return share(req, res); }
  if (/^\/onest[\w-]*\.woff2$/.test(path)) { res.writeHead(200, { 'Content-Type': 'font/woff2' }); return res.end(await readFile('public' + path)); }
  if (path === '/leather.jpg') { res.writeHead(200, { 'Content-Type': 'image/jpeg' }); return res.end(await readFile('public/leather.jpg')); }
  if (path !== '/') { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(await readFile('public/index.html'));
}).listen(port, () => console.log(`Open http://localhost:${port}`));
