import { createHash } from 'node:crypto';
import { globSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The files in public/ keep their names, and GitHub Pages caches them for 10 minutes.
// Requesting them as ?v=<hash of their content> keeps new code from reading old data.
const hash = createHash('sha256');
for (const file of globSync('public/**/*.json').sort()) hash.update(file).update(readFileSync(file));

export default defineConfig({
  define: { __DATA_VERSION__: JSON.stringify(hash.digest('hex').slice(0, 8)) },
});
