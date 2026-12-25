// Serves tests/gallery (PNG + ASCII text pairs from `npm run gallery`) as a simple web page.
// Usage: npm run gallery:view [-- --port 5174]. Binds to all interfaces (LAN + Tailscale).
//        npm run gallery:export  writes a static copy to site/gallery/ (published on GitHub Pages).
import { createServer } from 'node:http';
import { readdirSync, readFileSync, existsSync, mkdirSync, copyFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../tests/gallery/', import.meta.url));
const port = Number(process.argv[process.argv.indexOf('--port') + 1]) || 5174;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

function page() {
  const names = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')).sort() : [];
  const cards = names.map((png) => {
    const id = png.replace(/\.png$/, '');
    const txt = existsSync(join(dir, `${id}.txt`)) ? readFileSync(join(dir, `${id}.txt`), 'utf8') : '';
    return `<figure><a href="${png}"><img src="${png}" loading="lazy"></a><figcaption>${id}</figcaption><details><summary>Text</summary><pre>${esc(txt)}</pre></details></figure>`;
  });
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SchulSimulator67 Galerie</title>
<style>body{background:#1a1424;color:#eee;font-family:system-ui;margin:16px}h1{font-size:20px}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}
figure{margin:0;background:#272441;border-radius:10px;padding:10px}img{width:100%;image-rendering:pixelated;border-radius:6px}
figcaption{margin:6px 0;font-weight:bold}pre{font:11px/1.2 ui-monospace,monospace;overflow:auto;background:#17162d;padding:8px;border-radius:6px}</style>
<h1>SchulSimulator67 Galerie (${names.length} Bilder)</h1><div class="g">${cards.join('')}</div>`;
}

if (process.argv.includes('--export')) {
  const out = fileURLToPath(new URL('../site/gallery/', import.meta.url));
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (/\.(png|txt)$/.test(f)) unlinkSync(join(out, f));
  for (const f of readdirSync(dir)) if (/\.(png|txt)$/.test(f)) copyFileSync(join(dir, f), join(out, f));
  writeFileSync(join(out, 'index.html'), page());
  console.log(`exported to ${out}`);
  process.exit(0);
}

createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (url === '/') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page());
  const file = join(dir, url.replace(/[^\w.-]/g, ''));
  if (!file.startsWith(dir) || !existsSync(file)) return void res.writeHead(404).end('not found');
  res.writeHead(200, { 'content-type': extname(file) === '.png' ? 'image/png' : 'text/plain; charset=utf-8' }).end(readFileSync(file));
}).listen(port, '0.0.0.0', () => console.log(`Galerie: http://localhost:${port}/  (Tailscale/LAN: gleiche Adresse wie der Dev-Server, Port ${port})`));
