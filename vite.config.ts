import react from '@vitejs/plugin-react';
import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
/** Один index.html в корне; ролики лежат рядом в папке video. */
export default defineConfig({
  root: path('./src'),
  plugins: [react(), viteSingleFile(), { name: 'to-root', closeBundle: () => copyFileSync(path('./dist/index.html'), path('./index.html')) }],
  build: { outDir: path('./dist'), emptyOutDir: true, assetsInlineLimit: 100_000_000 },
});
