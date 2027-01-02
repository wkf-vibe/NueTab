import { build } from 'esbuild';
import { cpSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

await build({
  entryPoints: {
    script: resolve(root, 'src/main.ts'),
    background: resolve(root, 'src/background.ts'),
    popup: resolve(root, 'src/popup.ts'),
  },
  outdir: dist,
  bundle: true,
  format: 'iife',
  target: ['chrome114', 'firefox140'],
  sourcemap: false,
  minify: false,
  charset: 'utf8',
});

const staticFiles = [
  'manifest.json',
  'nuetab.html',
  'popup.html',
  'style.css',
  'icon-16.png',
  'icon-48.png',
  'icon-128.png',
  'icon.png',
  'LICENSE',
];

for (const file of staticFiles) {
  const src = resolve(root, file);
  if (existsSync(src)) {
    cpSync(src, resolve(dist, file));
  }
}

console.log('Build completed -> dist/');
