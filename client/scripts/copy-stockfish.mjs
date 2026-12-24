import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const outDir = path.resolve(process.cwd(), 'public', 'stockfish');
fs.mkdirSync(outDir, { recursive: true });

let pkgPath;
try {
  pkgPath = require.resolve('stockfish/package.json');
} catch {
  console.warn('[copy-stockfish] stockfish package not found, skipping copy.');
  process.exit(0);
}

const pkgDir = path.dirname(pkgPath);
const binDir = path.join(pkgDir, 'bin');
const searchDir = fs.existsSync(binDir) ? binDir : pkgDir;

const entries = fs.readdirSync(searchDir);
const jsFile =
  entries.find((f) => f.includes('lite-single') && f.endsWith('.js')) ??
  entries.find((f) => f.includes('single') && f.endsWith('.js')) ??
  entries.find((f) => f.endsWith('.js') && f.startsWith('stockfish'));

const wasmFile = jsFile
  ? entries.find((f) => f === jsFile.replace(/\.js$/, '.wasm')) ??
    entries.find((f) => f.includes('lite-single') && f.endsWith('.wasm'))
  : undefined;

if (!jsFile) {
  console.warn('[copy-stockfish] Could not find Stockfish JS worker in', searchDir, entries);
  process.exit(0);
}

const destJs = path.join(outDir, jsFile);
const srcJs = path.join(searchDir, jsFile);
const jsSame =
  fs.existsSync(destJs) && fs.statSync(destJs).size === fs.statSync(srcJs).size;

const destWasm = wasmFile ? path.join(outDir, wasmFile) : null;
const srcWasm = wasmFile ? path.join(searchDir, wasmFile) : null;
const wasmSame =
  !wasmFile ||
  (fs.existsSync(destWasm) && fs.statSync(destWasm).size === fs.statSync(srcWasm).size);

if (!jsSame || !wasmSame) {
  for (const existing of fs.readdirSync(outDir)) {
    if (existing.endsWith('.js') || existing.endsWith('.wasm')) {
      fs.unlinkSync(path.join(outDir, existing));
    }
  }
  fs.copyFileSync(srcJs, destJs);
  if (wasmFile && srcWasm && destWasm) {
    fs.copyFileSync(srcWasm, destWasm);
  }
}

// Copy license file if present (GPLv3 compliance)
for (const lic of ['Copying.txt', 'COPYING', 'LICENSE', 'AUTHORS']) {
  const srcLic = path.join(pkgDir, lic);
  if (fs.existsSync(srcLic)) {
    fs.copyFileSync(srcLic, path.join(outDir, lic));
  }
}

fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify(
    {
      worker: `/stockfish/${jsFile}`,
      wasm: wasmFile ? `/stockfish/${wasmFile}` : null,
      license: 'GPL-3.0',
    },
    null,
    2,
  ),
);

console.log(`[copy-stockfish] Copied ${jsFile}${wasmFile ? ` + ${wasmFile}` : ''} -> public/stockfish/`);
