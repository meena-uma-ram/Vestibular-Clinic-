// Builds the standalone edition as one self-contained HTML file (see tools/inline-standalone.cjs).
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

/** virtual:learn: every file under public/learn as { 'criteria.html': '…', 'm/dh.json': '…' }, JSON minified,
 *  gzipped and base64-encoded (4 MB of step figures shrink to well under 1 MB); unpacked in the browser. */
function inlineLearn(): Plugin {
  const root = join(__dirname, 'public/learn');
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  return {
    name: 'inline-learn',
    resolveId: (id) => (id === 'virtual:learn' ? '\0virtual:learn' : null),
    load(id) {
      if (id !== '\0virtual:learn') return null;
      const files: Record<string, string> = {};
      for (const f of walk(root)) {
        const text = readFileSync(f, 'utf8');
        files[relative(root, f).split('\\').join('/')] = f.endsWith('.json') ? JSON.stringify(JSON.parse(text)) : text;
      }
      return `export default ${JSON.stringify(gzipSync(JSON.stringify(files), { level: 9 }).toString('base64'))};`;
    },
  };
}

export default defineConfig({
  plugins: [react(), inlineLearn()],
  base: './',
  build: {
    outDir: 'dist-standalone',
    emptyOutDir: true,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 8000,
    rollupOptions: { input: 'standalone.html', output: { inlineDynamicImports: true } },
  },
});
