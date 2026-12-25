// Keep one headless Chrome running for fast repeated probes/tests (they reuse it on CDP_PORT).
// Usage: npm run browser   (Ctrl+C to stop)
import { PORT, spawnChrome } from '../tests/lib/browser.mjs';

const p = spawnChrome();
console.log(`headless Chrome on CDP port ${PORT} (pid ${p.pid}); probes and tests reuse it. Ctrl+C to stop.`);
const stop = () => { p.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
p.on('exit', (c) => { console.log(`Chrome exited (${c})`); process.exit(c ?? 0); });
