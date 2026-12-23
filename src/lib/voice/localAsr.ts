/**
 * Fully offline speech-to-text: Whisper (quantized, ONNX) via transformers.js.
 * Model and runtime files are served same-origin from /models and /ort
 * (see scripts/fetch-offline-assets.mjs); nothing ever leaves the device.
 */
import { pipeline, env } from '@huggingface/transformers';
import type { Lang } from '../../i18n';

let configured = false;
let transcriber: Promise<
  (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text?: string } | string>
> | null = null;

function configure(): void {
  if (configured) return;
  env.allowLocalModels = true;
  env.allowRemoteModels = false;
  env.localModelPath = '/models/';
  // The typing marks the wasm backend optional; it always exists at runtime.
  const wasm = (env.backends as { onnx: { wasm: { wasmPaths?: string; numThreads?: number } } }).onnx.wasm;
  wasm.wasmPaths = '/ort/';
  // No cross-origin isolation in the app shell: force single-threaded WASM.
  wasm.numThreads = 1;
  configured = true;
}

const WHISPER_LANGUAGE: Record<Lang, string> = { ar: 'arabic', fr: 'french', en: 'english' };

/** Decode any browser-recodable audio blob to 16 kHz mono Float32 (Whisper input). */
async function blobToFloat32(blob: Blob): Promise<Float32Array> {
  const buf = await blob.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx({ sampleRate: 16000 });
  try {
    const audio = await ctx.decodeAudioData(buf);
    if (audio.numberOfChannels === 1) {
      return audio.getChannelData(0).slice(0);
    }
    const out = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const ch = audio.getChannelData(c);
      for (let i = 0; i < audio.length; i++) out[i] += ch[i] / audio.numberOfChannels;
    }
    return out;
  } finally {
    void ctx.close();
  }
}

/**
 * Transcribe an audio blob locally. Resolves to the recognized text
 * (empty string when nothing was recognized). Throws when the model
 * cannot be loaded — callers should fall back or surface an error.
 */
export async function transcribeLocally(blob: Blob, lang: Lang): Promise<string> {
  configure();
  if (!transcriber) {
    transcriber = pipeline('automatic-speech-recognition', 'whisper-base', {
      dtype: 'q8',
      device: 'wasm',
    }) as Promise<
      (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text?: string } | string>
    >;
  }
  const fn = await transcriber;
  const audio = await blobToFloat32(blob);
  const out = await fn(audio, { language: WHISPER_LANGUAGE[lang], task: 'transcribe' });
  const text = typeof out === 'string' ? out : (out?.text ?? '');
  return text.trim();
}

/** Warm the model up in the background (called after first successful use). */
export function prewarmLocalAsr(): void {
  try {
    configure();
    if (!transcriber) {
      transcriber = pipeline('automatic-speech-recognition', 'whisper-base', {
        dtype: 'q8',
        device: 'wasm',
      }) as Promise<
        (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text?: string } | string>
      >;
    }
  } catch {
    // ignore — first real call will retry
  }
}
