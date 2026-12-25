// Minimal headless-Chrome driver over the Chrome DevTools Protocol (no dependencies).
// Reuses a Chrome already listening on CDP_PORT (e.g. started by `npm run browser`), else spawns one
// and kills it on close(). Each session gets its own tab, so several test files can run in parallel.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const PORT = Number(process.env.CDP_PORT ?? 9333);
export const GAME_URL = process.env.GAME_URL ?? 'http://localhost:5173/';
export const SIZE = { width: 1000, height: 720 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cdpUp() {
  try { return (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok; } catch { return false; }
}

export function spawnChrome() {
  return spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--no-first-run', '--no-default-browser-check',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/schulsim-chrome-${PORT}`,
    `--window-size=${SIZE.width},${SIZE.height}`, 'about:blank',
  ], { stdio: 'ignore' });
}

async function ensureChrome() {
  if (await cdpUp()) return null;
  const proc = spawnChrome();
  for (let i = 0; i < 100 && !(await cdpUp()); i++) await sleep(50);
  if (!(await cdpUp())) throw new Error(`Chrome did not come up on port ${PORT}`);
  return proc;
}

export class Session {
  /** @param {{ url?: string, query?: string }} opts */
  static async open(opts = {}) {
    const s = new Session();
    s.proc = await ensureChrome();
    const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json();
    s.targetId = t.id;
    s.ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((res, rej) => { s.ws.onopen = res; s.ws.onerror = rej; });
    s.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && s.pending.has(m.id)) { s.pending.get(m.id)(m); s.pending.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') s.errors.push(m.params.exceptionDetails?.exception?.description ?? 'exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') s.errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    };
    await s.send('Page.enable');
    await s.send('Runtime.enable');
    await s.send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false });
    await s.load(opts.query ?? '?nofade');
    return s;
  }

  constructor() { this.id = 0; this.pending = new Map(); this.errors = []; }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = ++this.id;
      this.pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Load the game and wait until window.__game is ready. */
  async load(query = '?nofade') {
    await this.send('Page.navigate', { url: GAME_URL + query });
    for (let i = 0; i < 300; i++) {
      await sleep(50);
      if (await this.eval('!!(window.__game && window.__game.ready())').catch(() => false)) return;
    }
    throw new Error(`game did not become ready at ${GAME_URL}${query} (is the Vite dev server running?)`);
  }

  /** Evaluate an expression (promises awaited); throws on page exceptions. */
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  /** Call window.__game.<fn>(...args). */
  call(fn, ...args) {
    return this.eval(`window.__game.${fn}(${args.map((a) => JSON.stringify(a)).join(',')})`);
  }

  run(cmd) { return this.call('run', cmd); }
  describe() { return this.call('describe'); }
  info() { return this.call('info'); }
  setup(manifest) { return this.call('setup', manifest); }

  async screenshot(file) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(data, 'base64'));
    return file;
  }

  async close() {
    try { this.ws.close(); } catch { /* ignore */ }
    await fetch(`http://127.0.0.1:${PORT}/json/close/${this.targetId}`).catch(() => {});
    if (this.proc) this.proc.kill();
  }
}
