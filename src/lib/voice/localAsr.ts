/**
 * Fully offline speech-to-text: Whisper (quantized, ONNX) via transformers.js in
 * a worker. Nothing ever leaves the device.
 */
import type { Lang } from '../../i18n';
import type { AsrRequest, AsrResponse } from './asr.worker';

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

let worker: Worker | null = null;
let nextId = 1;

function getWorker(): Worker {
  worker ??= new Worker(new URL('./asr.worker.ts', import.meta.url), { type: 'module' });
  return worker;
}

/**
 * Transcribe an audio blob locally. Resolves to the recognized text
 * (empty string when nothing was recognized). Throws when the audio or the
 * model cannot be loaded.
 */
export async function transcribeLocally(blob: Blob, lang: Lang): Promise<string> {
  const audio = await blobToFloat32(blob);
  const target = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      target.removeEventListener('message', onMessage);
      target.removeEventListener('error', onError);
    };
    const onMessage = ({ data }: MessageEvent<AsrResponse>) => {
      if (data.id !== id) return;
      cleanup();
      if (data.error !== undefined) reject(new Error(data.error));
      else resolve(data.text ?? '');
    };
    const onError = (e: ErrorEvent) => {
      cleanup();
      target.terminate();
      if (worker === target) worker = null;
      reject(new Error(e.message || 'Speech worker failed to load'));
    };
    target.addEventListener('message', onMessage);
    target.addEventListener('error', onError);
    const request: AsrRequest = { id, audio, language: lang };
    target.postMessage(request, [audio.buffer]);
  });
}
