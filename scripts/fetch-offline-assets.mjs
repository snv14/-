/**
 * Copies the offline assets (Whisper ONNX model, onnxruntime-web WASM runtime,
 * Tesseract OCR core + language data) from node_modules into public/ so the app
 * serves them same-origin. Run after `bun install`:
 *
 *   npm run assets:offline
 *
 * The heavy files are git-ignored; they are reproducible from package.json deps.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let copied = 0;
let bytes = 0;

function copy(srcRel, dstRel) {
  const src = path.join(root, srcRel);
  const dst = path.join(root, dstRel);
  if (!fs.existsSync(src)) {
    console.warn(`skip (missing): ${srcRel}`);
    return;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true, force: true });
  const size = fs.statSync(dst).size;
  copied += 1;
  bytes += size;
  console.log(`copied ${srcRel} -> ${dstRel} (${(size / 1024 / 1024).toFixed(1)} MB)`);
}

// Whisper (speech-to-text) — quantized q8 encoder + merged decoder
copy('node_modules/sts-whisper-base/models/Xenova/whisper-base', 'public/models/whisper-base');

// onnxruntime-web WASM runtime (set env.backends.onnx.wasm.wasmPaths to /ort/).
// Copy the whole simd-threaded family (plain + asyncify + jsep) so any build
// variant the runtime picks resolves same-origin.
{
  const ortDist = path.join(root, 'node_modules/onnxruntime-web/dist');
  if (fs.existsSync(ortDist)) {
    for (const f of fs.readdirSync(ortDist)) {
      if (f.startsWith('ort-wasm-simd-threaded') && /\.(mjs|wasm)$/.test(f)) {
        copy(path.join('node_modules/onnxruntime-web/dist', f), path.join('public/ort', f));
      }
    }
  } else {
    console.warn('skip (missing): node_modules/onnxruntime-web/dist');
  }
}

// Tesseract OCR: language data (gzip traineddata) + LSTM cores
for (const lang of ['ara', 'fra', 'eng']) {
  copy(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`, `public/tesseract/${lang}.traineddata.gz`);
}
copy('node_modules/tesseract.js/dist/worker.min.js', 'public/tesseract/worker.min.js');
for (const core of [
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-lstm.wasm',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm',
  'tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-relaxedsimd-lstm.wasm',
]) {
  copy(`node_modules/tesseract.js-core/${core}`, `public/tesseract/${core}`);
}

console.log(`done: ${copied} files, ${(bytes / 1024 / 1024).toFixed(1)} MB`);
