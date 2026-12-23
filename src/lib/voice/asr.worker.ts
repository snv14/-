/** Runs Whisper off the main thread so the screen stays responsive. */
import { env, pipeline } from '@huggingface/transformers';

type Transcriber = (
  audio: Float32Array,
  options: Record<string, unknown>
) => Promise<{ text?: string }>;

export interface AsrRequest {
  id: number;
  audio: Float32Array;
  /** Whisper language code, e.g. "ar". */
  language: string;
}
export interface AsrResponse {
  id: number;
  text?: string;
  error?: string;
}

const scope = self as unknown as {
  location: Location;
  onmessage: ((e: MessageEvent<AsrRequest>) => void) | null;
  postMessage: (message: AsrResponse) => void;
};

// Model and runtime are served same-origin (scripts/fetch-offline-assets.mjs).
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false; // already on the device (APK) or in the service worker cache
// Must stay a path: with a full URL the library skips its local file checks.
env.localModelPath = '/models/';
const wasm = (env.backends as { onnx: { wasm: { wasmPaths?: string; numThreads?: number } } }).onnx.wasm;
wasm.wasmPaths = `${scope.location.origin}/ort/`;
wasm.numThreads = 1; // no cross-origin isolation

let transcriber: Promise<Transcriber> | null = null;

function loadTranscriber(): Promise<Transcriber> {
  transcriber ??= (
    pipeline('automatic-speech-recognition', 'whisper-base', {
      dtype: 'q8',
      device: 'wasm',
    }) as unknown as Promise<Transcriber>
  ).catch((err) => {
    transcriber = null; // allow a retry
    throw err;
  });
  return transcriber;
}

/** Whisper sometimes loops on unclear audio: keep one copy of a phrase said 3+ times. */
function collapseLoops(text: string): string {
  return text.replace(/(\S+(?:\s+\S+){0,5}?)(?:\s+\1){2,}(?!\S)/gu, '$1').trim();
}

// No text prompt on purpose: tested, and it made the model invent amounts and dates.
async function transcribe({ audio, language }: AsrRequest): Promise<string> {
  const run = await loadTranscriber();
  const out = await run(audio, {
    language,
    task: 'transcribe',
    // Fast speech stays well below this; it also bounds the time lost on a loop.
    max_new_tokens: Math.min(200, 16 + Math.ceil((audio.length / 16000) * 8)),
  });
  return collapseLoops(out.text ?? '');
}

scope.onmessage = async ({ data }) => {
  try {
    scope.postMessage({ id: data.id, text: await transcribe(data) });
  } catch (err) {
    scope.postMessage({ id: data.id, error: err instanceof Error ? err.message : String(err) });
  }
};
