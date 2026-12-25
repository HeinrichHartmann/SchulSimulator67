// Run text commands against the game in headless Chrome and print the ASCII state.
// Usage (see docs/testing.md):
//   npm run probe -- 'setup {"map":"schulhof","x":12,"y":12,"face":"down"}; interact; describe'
//   npm run probe -- path/to/script.txt|.json [-v] [--shot name]
import { existsSync, readFileSync } from 'node:fs';
import { Session } from '../tests/lib/browser.mjs';

const args = process.argv.slice(2);
const verbose = args.includes('-v');
const shotI = args.indexOf('--shot');
const shot = shotI >= 0 ? args[shotI + 1] : null;
const input = args.filter((a, i) => a !== '-v' && (shotI < 0 || (i !== shotI && i !== shotI + 1))).join(' ').trim();
if (!input) {
  console.error('usage: npm run probe -- "<cmd>; <cmd>; ..." | <script.txt|script.json> [-v] [--shot name]');
  process.exit(2);
}

/** Commands from a file or inline text. JSON: a manifest object, { setup, steps }, or an array of commands. */
function parse(src) {
  const text = existsSync(src) ? readFileSync(src, 'utf8') : src;
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    const j = JSON.parse(t);
    if (Array.isArray(j)) return j;
    if (j.map) return [`setup ${JSON.stringify(j)}`];
    return [...(j.setup ? [`setup ${JSON.stringify(j.setup)}`] : []), ...(j.steps ?? [])];
  }
  return t.split(/\n|;(?![^{]*})/).map((s) => s.trim()).filter(Boolean);
}

const cmds = parse(input);
const t0 = Date.now();
const s = await Session.open();
let code = 0;
try {
  for (const c of cmds) {
    if (verbose) console.log(`\n$ ${c}`);
    const out = await s.run(c);
    if (out) { console.log(out); }
    if (verbose && !/^(describe|show|setup)/.test(c)) console.log(await s.describe());
  }
  if (!verbose && !/^(describe|show)/.test(cmds.at(-1) ?? '')) console.log(await s.describe());
  if (shot) console.log('screenshot:', await s.screenshot(`tests/gallery/probe/${shot}.png`));
} catch (e) {
  console.error('ERROR:', e.message);
  console.log(await s.describe().catch(() => ''));
  code = 1;
}
if (s.errors.length) console.error('page errors:\n  ' + s.errors.join('\n  '));
console.error(`(${cmds.length} commands, ${Date.now() - t0} ms)`);
await s.close();
process.exit(code);
