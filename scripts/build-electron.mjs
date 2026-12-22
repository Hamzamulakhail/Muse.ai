import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const args = new Set(process.argv.slice(2));
const runRenderer = args.has('--all') || args.has('--renderer');
const runMain = args.has('--all') || args.has('--main') || args.size === 0;

function buildRenderer() {
  const viteBin = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  const result = spawnSync(process.execPath, [viteBin, 'build'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_BUILD: 'true',
    },
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

async function buildMainAndPreload() {
  const outDir = path.join(rootDir, 'dist-electron');
  fs.mkdirSync(outDir, { recursive: true });

  await Promise.all([
    esbuild.build({
      entryPoints: [path.join(rootDir, 'electron', 'main.ts')],
      outfile: path.join(outDir, 'main.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      external: ['electron'],
      sourcemap: false,
      minify: false,
      logLevel: 'info',
    }),
    esbuild.build({
      entryPoints: [path.join(rootDir, 'electron', 'preload.ts')],
      outfile: path.join(outDir, 'preload.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      target: 'node20',
      external: ['electron'],
      sourcemap: false,
      minify: false,
      logLevel: 'info',
    }),
  ]);
}

function ensureIcons() {
  const icoPath = path.join(rootDir, 'build', 'icon.ico');
  if (!fs.existsSync(icoPath)) {
    const genScript = path.join(rootDir, 'scripts', 'generate-icon.mjs');
    const result = spawnSync(process.execPath, [genScript], {
      cwd: rootDir,
      stdio: 'inherit',
    });
    if (result.status !== 0) {
      process.exit(result.status ?? 1);
    }
  }
}

async function main() {
  ensureIcons();
  if (runRenderer) {
    buildRenderer();
  }
  if (runMain) {
    await buildMainAndPreload();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
