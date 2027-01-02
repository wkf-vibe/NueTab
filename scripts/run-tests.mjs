import { build } from 'esbuild';
import { mkdirSync, rmSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const testDir = resolve(root, 'tests');
const outDir = resolve(root, '.tmp-tests');

const entries = readdirSync(testDir)
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => resolve(testDir, f));

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

try {
  await build({
    entryPoints: entries,
    outdir: outDir,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outExtension: { '.js': '.mjs' },
  });

  const builtFiles = readdirSync(outDir)
    .filter((f) => f.endsWith('.mjs'))
    .map((f) => resolve(outDir, f));

  const res = spawnSync(process.execPath, ['--test', ...builtFiles], {
    stdio: 'inherit',
  });
  process.exitCode = res.status ?? 1;
} finally {
  rmSync(outDir, { recursive: true, force: true });
}
