import { defineConfig } from 'vite';
import { cpSync, copyFileSync } from 'node:fs';

// The icons, web app manifest and service worker are referenced by fixed paths (./app/…, ./sw.js),
// the same whether GitHub Pages serves this source as-is or the built site. Copy them over unchanged.
const copyAppFiles = {
  name: 'copy-app-files',
  closeBundle() {
    cpSync('app', 'dist/app', { recursive: true });
    copyFileSync('sw.js', 'dist/sw.js');
  },
};

// base './' lets the built site work from any sub-path (e.g. https://user.github.io/repo/)
export default defineConfig({ base: './', plugins: [copyAppFiles] });
