/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;
// Use @huggingface/transformers' version-matched object CDN default (keeps WASM cache intact).
// Avoid SharedArrayBuffer errors on non-COOP/COEP hosts like GitHub Pages.
if (env.backends?.onnx?.wasm && !self.crossOriginIsolated) {
  env.backends.onnx.wasm.numThreads = 1;
}

const MODEL_ID = 'onnx-community/Supertonic-TTS-2-ONNX';
const VOICE_BASE_URL = 'https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX/resolve/main/voices/';

interface TtsWorkerMsgIn {
  type: 'load' | 'synthesize' | 'dispose';
  preferDevice?: 'wasm' | 'webgpu';
  reqId?: number;
  text?: string;
  voiceId?: string;
  speed?: number;
  steps?: number;
}

type TtsPipelineFn = (
  text: string,
  opts: {
    speaker_embeddings: Float32Array;
    num_inference_steps: number;
    speed: number;
  },
) => Promise<{ audio: Float32Array | number[]; sampling_rate?: number }>;

let ttsPipe: (TtsPipelineFn & { dispose?: () => Promise<void> }) | null = null;
let activeDevice: 'webgpu' | 'wasm' | null = null;
const voiceCache = new Map<string, Float32Array>();
const fileProgress = new Map<string, { loaded: number; total: number }>();

function post(msg: Record<string, unknown>, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    self.postMessage(msg, { transfer });
  } else {
    self.postMessage(msg);
  }
}

async function fetchVoiceEmbedding(voiceId: string): Promise<Float32Array> {
  const safeId = /^(F|M)[1-5]$/.test(voiceId) ? voiceId : 'F2';
  const cached = voiceCache.get(safeId);
  if (cached) return cached;
  const res = await fetch(`${VOICE_BASE_URL}${safeId}.bin`);
  if (!res.ok) {
    throw new Error(`Failed to fetch voice style ${safeId}.bin (HTTP ${res.status})`);
  }
  const buf = await res.arrayBuffer();
  const vec = new Float32Array(buf);
  voiceCache.set(safeId, vec);
  return vec;
}

async function disposeEngine(): Promise<void> {
  if (ttsPipe && typeof ttsPipe.dispose === 'function') {
    await ttsPipe.dispose();
  }
  ttsPipe = null;
  activeDevice = null;
  fileProgress.clear();
}

async function loadEngine(preferDevice: 'wasm' | 'webgpu' = 'webgpu'): Promise<void> {
  if (ttsPipe && activeDevice) {
    post({ type: 'status', status: 'ready', device: activeDevice });
    return;
  }

  fileProgress.clear();
  post({ type: 'status', status: 'downloading', progress: 0, detail: 'Fetching Supertonic-2 shards…' });

  const progressCb = (info: { status?: string; file?: string; loaded?: number; total?: number; progress?: number }) => {
    if (info.status === 'progress' && info.file) {
      fileProgress.set(info.file, {
        loaded: info.loaded ?? 0,
        total: info.total ?? 0,
      });
      let sumLoaded = 0;
      let sumTotal = 0;
      for (const entry of fileProgress.values()) {
        sumLoaded += entry.loaded;
        sumTotal += entry.total;
      }
      const pct = sumTotal > 0 ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100)) : Math.round(info.progress ?? 0);
      const mbLoaded = (sumLoaded / 1e6).toFixed(0);
      const mbTotal = sumTotal > 0 ? `${(sumTotal / 1e6).toFixed(0)} MB` : '…';
      post({ type: 'progress', progress: pct, detail: `${mbLoaded} / ${mbTotal}` });
    } else if (info.status === 'initiate' && info.file) {
      post({ type: 'progress', detail: `Loading ${info.file.split('/').pop()}…` });
    }
  };

  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;

  // Respect preferDevice so Supertonic-2 uses WASM when LFM3 already holds WebGPU VRAM
  const attempts: ('webgpu' | 'wasm')[] =
    preferDevice === 'wasm' || !hasWebGpu ? ['wasm'] : ['webgpu', 'wasm'];
  let lastError: unknown = null;

  for (const device of attempts) {
    try {
      post({
        type: 'progress',
        detail: device === 'webgpu' ? 'Initializing Supertonic-2 (WebGPU)…' : 'Initializing Supertonic-2 (WASM)…',
      });
      const created = await (pipeline as unknown as (
        task: string,
        model: string,
        opts: Record<string, unknown>,
      ) => Promise<TtsPipelineFn & { dispose?: () => Promise<void> }>)(
        'text-to-speech',
        MODEL_ID,
        { device, progress_callback: progressCb },
      );
      ttsPipe = created;
      activeDevice = device;
      // Warm default voice embedding in background cache
      fetchVoiceEmbedding('F2').catch(() => undefined);
      post({ type: 'status', status: 'ready', device });
      return;
    } catch (err) {
      lastError = err;
      await disposeEngine();
    }
  }

  post({
    type: 'status',
    status: 'error',
    error: lastError instanceof Error ? lastError.message : String(lastError),
  });
}

async function synthesize(reqId: number, text: string, voiceId: string, speed: number, steps: number): Promise<void> {
  if (!ttsPipe) {
    post({ type: 'error', reqId, error: 'Neural voice engine is not loaded.' });
    return;
  }
  const started = performance.now();
  try {
    const embedding = await fetchVoiceEmbedding(voiceId);
    const wrapped = `<en>${text}</en>`;
    const output = await ttsPipe(wrapped, {
      speaker_embeddings: embedding,
      num_inference_steps: steps,
      speed,
    });
    const pcm =
      output.audio instanceof Float32Array
        ? new Float32Array(output.audio)
        : Float32Array.from(output.audio);
    const sampleRate = output.sampling_rate ?? 44100;
    const genMs = Math.round(performance.now() - started);
    post({ type: 'audio', reqId, pcm, sampleRate, genMs }, [pcm.buffer]);
  } catch (err) {
    post({
      type: 'error',
      reqId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

self.onmessage = async (event: MessageEvent<TtsWorkerMsgIn>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'load':
      await loadEngine(msg.preferDevice ?? 'webgpu');
      break;
    case 'synthesize':
      if (typeof msg.reqId === 'number' && msg.text) {
        await synthesize(msg.reqId, msg.text, msg.voiceId ?? 'F2', msg.speed ?? 1.06, msg.steps ?? 5);
      }
      break;
    case 'dispose':
      await disposeEngine();
      post({ type: 'status', status: 'idle' });
      break;
  }
};
