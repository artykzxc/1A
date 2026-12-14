import { defineConfig } from 'vite';
import { pwaBuild } from './scripts/pwa-build.js';

export default defineConfig({
    base: '/1A/',
    plugins: [pwaBuild()],

    server: {
        host: '0.0.0.0',
        port: 5173,
    },

    preview: {
        host: '0.0.0.0',
        port: 4173,
    },

    build: {
        target: 'es2020',
        outDir: 'dist',
        emptyOutDir: true,
        cssMinify: true,
    },
});
