import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const pkgLock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
const html = readFileSync(resolve(root, 'nuetab.html'), 'utf8');
const readme = readFileSync(resolve(root, 'README.md'), 'utf8');

const htmlMatch = html.match(/Version\s+(\d+\.\d+\.\d+)/);
const readmeMatch = readme.match(/badge\/version-(\d+\.\d+\.\d+)-/);

const versions = {
  'package.json': pkg.version,
  'package-lock.json': pkgLock.version,
  'package-lock.json(root)': pkgLock.packages?.['']?.version ?? 'MISSING',
  'manifest.json': manifest.version,
  'nuetab.html': htmlMatch?.[1] ?? 'MISSING',
  'README.md': readmeMatch?.[1] ?? 'MISSING',
};

const unique = new Set(Object.values(versions));
if (unique.size !== 1 || unique.has('MISSING')) {
  console.error('Version mismatch detected:', versions);
  process.exit(1);
}

console.log(`All versions match: ${pkg.version}`);
