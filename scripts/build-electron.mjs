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
      external: ['electron', 'electron-updater'],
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

function buildIcoFromSinglePng(pngBuffer, size = 256) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = icon
  header.writeUInt16LE(1, 4); // 1 image entry

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size; // 0 means 256
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0; // palette
  entry[3] = 0; // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12); // offset right after 6 + 16 header bytes

  return Buffer.concat([header, entry, pngBuffer]);
}

function ensureBuildIcons() {
  const buildDir = path.join(rootDir, 'build');
  const icoPath = path.join(buildDir, 'icon.ico');
  const pngPath = path.join(buildDir, 'icon.png');
  const logoSrcPath = path.join(rootDir, 'src', 'assets', 'logo.png');

  if (fs.existsSync(icoPath) && fs.existsSync(pngPath)) {
    return;
  }

  if (fs.existsSync(logoSrcPath)) {
    fs.mkdirSync(buildDir, { recursive: true });
    const pngBuffer = fs.readFileSync(logoSrcPath);
    if (!fs.existsSync(pngPath)) {
      fs.writeFileSync(pngPath, pngBuffer);
    }
    if (!fs.existsSync(icoPath)) {
      fs.writeFileSync(icoPath, buildIcoFromSinglePng(pngBuffer, 256));
    }
    console.log('Generated build/icon.ico and build/icon.png from src/assets/logo.png');
  }
}

async function main() {
  ensureBuildIcons();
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
