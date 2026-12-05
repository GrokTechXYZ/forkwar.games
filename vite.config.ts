import { defineConfig } from 'vite';
// three.js lives in its own chunk (about 150 KB gzipped), loaded after the page shows.
export default defineConfig({ base: './', build: { outDir: 'dist', sourcemap: false, chunkSizeWarningLimit: 700 } });
