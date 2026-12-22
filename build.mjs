// Bundles src/ into one self-contained page: "TIRE MONEY.html".
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const OUT = 'TIRE MONEY.html';
const FONT = 'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-italic.woff2';

async function build() {
  const t = Date.now();
  const js = await esbuild.build({
    entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife',
    target: 'es2022', write: false, legalComments: 'none', metafile: true,
  });
  // a stray comment or typo can make the bundler drop a whole file without an error, so check that every part is really in there
  const parts = Object.values(js.metafile.outputs)[0].inputs;
  for (const [f, min] of Object.entries({ 'src/game/physics.js': 3000, 'src/game/input.js': 2000, 'src/game/score.js': 2000, 'src/ui/hud.js': 3000, 'src/audio.js': 4000, 'src/gfx/smoke.js': 3000, 'src/gfx/toon.js': 9000, 'src/world/world.js': 9000, 'src/car/sedan.js': 9000, 'src/car/cars.js': 9000 })) if (!parts[f] || parts[f].bytesInOutput < min) throw new Error(`${f} is missing from the build (${parts[f] ? parts[f].bytesInOutput : 0} bytes)`);
  const css = fs.readFileSync('src/ui/style.css', 'utf8')
    .replace('%FONT%', 'data:font/woff2;base64,' + fs.readFileSync(FONT).toString('base64'));
  const html = fs.readFileSync('src/index.html', 'utf8')
    .replace('/*CSS*/', () => css)
    .replace('/*JS*/', () => js.outputFiles[0].text.replace(/<\/script/g, '<\\/script'));
  fs.writeFileSync(OUT, html);
  console.log(`built ${OUT} ${(html.length / 1024) | 0} KB in ${Date.now() - t} ms`);
  return html;
}

if (process.argv.includes('--serve')) {
  // Rebuilds on every page load, so a refresh always shows the latest source.
  http.createServer(async (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    if (url !== '/' && url !== '/index.html') { res.writeHead(404); return res.end(); }
    try {
      const html = await build();
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(html);
    } catch (e) {
      console.error(e.message);
      res.writeHead(500, { 'content-type': 'text/plain' }); res.end(String(e.message));
    }
  }).listen(5188, () => console.log('http://localhost:5188'));
} else {
  const html = await build(), i = process.argv.indexOf('--web');
  if (i > 0) { // node build.mjs --web https://site.address  ->  web/ (what goes on Vercel), with link-preview tags
    const url = process.argv[i + 1], say = 'Go sideways until the tires are gone, then buy more. A comic-book drift game with ridiculous smoke. Plays on your phone or computer.';
    const tags = `<meta name="description" content="${say}">
<meta property="og:type" content="website"><meta property="og:title" content="TIRE MONEY"><meta property="og:description" content="${say}"><meta property="og:url" content="${url}/"><meta property="og:image" content="${url}/preview.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%2317131f'/%3E%3Ccircle cx='16' cy='16' r='7.5' fill='none' stroke='%23fff' stroke-width='4'/%3E%3C/svg%3E">
`;
    fs.mkdirSync('web', { recursive: true }); fs.writeFileSync('web/index.html', html.replace(/<meta name="claude:search"[^>]*>\n/, () => tags));
    fs.writeFileSync('web/vercel.json', JSON.stringify({ headers: [{ source: '/(.*)', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }] }] }, null, 2) + '\n');
    console.log('web/ ready for ' + url);
  }
}
