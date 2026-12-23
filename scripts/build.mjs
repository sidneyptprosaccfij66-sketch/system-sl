// Build script: esbuild from the preinstalled toolset (npm registry is unavailable here).
import { createRequire } from 'node:module';
import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire('/opt/npm-tools/node_modules/');
const esbuild = require('esbuild');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const NODE_PATHS = ['/opt/npm-tools/node_modules'];
const dev = process.argv.includes('--dev');

const common = {
  bundle: true,
  format: 'esm',
  target: ['es2022', 'safari16'],
  nodePaths: NODE_PATHS,
  external: ['https://*'],
  jsx: 'automatic',
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  define: { 'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production') },
  loader: { '.woff': 'file', '.woff2': 'file', '.svg': 'file', '.png': 'file' },
  logLevel: 'warning',
  absWorkingDir: root,
};

async function buildApp() {
  const out = path.join(root, 'dist');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(path.join(root, 'public'), out, { recursive: true });
  const entryPoints = { app: 'src/main.tsx' };
  if (existsSync(path.join(root, 'src/probe.tsx'))) entryPoints.probe = 'src/probe.tsx';
  await esbuild.build({ ...common, entryPoints, outdir: out, assetNames: 'assets/[name]-[hash]' });
  const version = Date.now().toString(36);
  const swPath = path.join(out, 'sw.js');
  if (existsSync(swPath)) {
    await writeFile(swPath, (await readFile(swPath, 'utf8')).replaceAll('__BUILD__', version));
  }
  console.log(`built dist/ (version ${version})`);
}

await buildApp();
