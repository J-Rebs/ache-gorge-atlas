/// <reference lib="webworker" />
import {
  AutoModelForCausalLM,
  AutoTokenizer,
  InterruptableStoppingCriteria,
  TextStreamer,
  env,
} from '@huggingface/transformers';
import {
  TOOL_SCHEMAS,
  getSystemPrompt,
  parseLfm3Output,
  sanitizeStreamingText,
  type ParsedToolCall,
} from './tools.ts';
import type { DocentMode } from '../types.ts';

env.allowLocalModels = false;
env.useBrowserCache = true;
// Use @huggingface/transformers' version-matched object CDN default (keeps WASM cache intact).
// Avoid SharedArrayBuffer errors on non-COOP/COEP hosts like GitHub Pages.
if (env.backends?.onnx?.wasm && !self.crossOriginIsolated) {
  env.backends.onnx.wasm.numThreads = 1;
}

interface WorkerMessageIn {
  type: 'probe' | 'load' | 'chat' | 'tool_result' | 'stop' | 'dispose';
  modelId?: string;
  dtype?: 'q4f16' | 'q4';
  messages?: ChatTurn[];
  mode?: DocentMode;
  enableThinking?: boolean;
  callId?: string;
  result?: unknown;
}

interface ChatTurn {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { type: 'function'; function: { name: string; arguments: Record<string, unknown> } }[];
}

let tokenizer: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>> | null = null;
let model: Awaited<ReturnType<typeof AutoModelForCausalLM.from_pretrained>> | null = null;
let loadedModelId: string | null = null;
let stoppingCriteria = new InterruptableStoppingCriteria();
let isBusy = false;

const pendingToolResolvers = new Map<string, (result: unknown) => void>();
const fileProgress = new Map<string, { loaded: number; total: number }>();

function post(msg: Record<string, unknown>): void {
  self.postMessage(msg);
}

async function checkWebGpu(): Promise<{ supported: boolean; adapterName?: string; lowVram?: boolean; reason?: string }> {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
    return { supported: false, reason: 'WebGPU is not available in this browser (try Chrome 113+ or Edge 113+).' };
  }
  try {
    const gpu = (navigator as Navigator & {
      gpu?: {
        requestAdapter: () => Promise<{
          info?: { vendor?: string; architecture?: string };
          limits?: { maxBufferSize?: number };
        } | null>;
      };
    }).gpu;
    const adapter = await gpu?.requestAdapter();
    if (!adapter) {
      return { supported: false, reason: 'No compatible WebGPU adapter was found.' };
    }
    const info = adapter.info;
    const name = [info?.vendor, info?.architecture].filter(Boolean).join(' ') || 'WebGPU Adapter';
    const maxBuf = adapter.limits?.maxBufferSize ?? 0;
    const lowVram = maxBuf > 0 && maxBuf < 512 * 1024 * 1024;
    return { supported: true, adapterName: name, lowVram };
  } catch (err) {
    return { supported: false, reason: err instanceof Error ? err.message : 'Failed to initialize WebGPU adapter.' };
  }
}

async function disposeModel(): Promise<void> {
  stoppingCriteria.interrupt();
  if (model && typeof (model as unknown as { dispose?: () => Promise<void> }).dispose === 'function') {
    await (model as unknown as { dispose: () => Promise<void> }).dispose();
  }
  model = null;
  tokenizer = null;
  loadedModelId = null;
  fileProgress.clear();
}

async function loadModel(modelId: string, dtype: 'q4f16' | 'q4'): Promise<void> {
  if (loadedModelId === modelId && model && tokenizer) {
    post({ type: 'status', status: 'ready', modelId });
    return;
  }

  const probe = await checkWebGpu();
  if (!probe.supported) {
    post({ type: 'status', status: 'unsupported', error: probe.reason });
    return;
  }

  await disposeModel();
  fileProgress.clear();
  post({ type: 'status', status: 'downloading', modelId, progress: 0, detail: 'Fetching tokenizer & config…' });

  const progressCb = (info: { status?: string; file?: string; loaded?: number; total?: number; progress?: number }) => {
    if (info.status === 'progress' && info.file) {
      fileProgress.set(info.file, { loaded: info.loaded ?? 0, total: info.total ?? 0 });
      let sumLoaded = 0;
      let sumTotal = 0;
      for (const entry of fileProgress.values()) {
        sumLoaded += entry.loaded;
        sumTotal += entry.total;
      }
      const pct = sumTotal > 0 ? Math.min(99, Math.round((sumLoaded / sumTotal) * 100)) : Math.round(info.progress ?? 0);
      const mbLoaded = (sumLoaded / 1e6).toFixed(0);
      const mbTotal = sumTotal > 0 ? `${(sumTotal / 1e6).toFixed(0)} MB` : '…';
      post({ type: 'progress', progress: pct, file: info.file, detail: `${mbLoaded} / ${mbTotal}` });
    } else if (info.status === 'initiate' && info.file) {
      post({ type: 'progress', detail: `Starting ${info.file.split('/').pop()}…` });
    }
  };

  try {
    tokenizer = await AutoTokenizer.from_pretrained(modelId, { progress_callback: progressCb });
    post({ type: 'progress', detail: probe.lowVram ? 'Low GPU buffer limit detected — loading cautiously…' : 'Compiling WebGPU shaders & loading weights…' });
    model = await AutoModelForCausalLM.from_pretrained(modelId, {
      dtype,
      device: 'webgpu',
      progress_callback: progressCb,
    });
    loadedModelId = modelId;
    post({ type: 'status', status: 'ready', modelId, adapterName: probe.adapterName });
  } catch (err) {
    await disposeModel();
    post({ type: 'status', status: 'error', error: err instanceof Error ? err.message : String(err) });
  }
}

async function generateOnce(
  conversation: ChatTurn[],
  enableThinking: boolean,
  includeTools: boolean,
  onStream: (rawAccumulated: string, chunkCount: number, decodeMs: number) => void,
): Promise<{ raw: string; decodedTokens: number; decodeMs: number; totalMs: number }> {
  if (!model || !tokenizer) throw new Error('Model is not loaded.');

  const tok = tokenizer as unknown as {
    apply_chat_template: (
      msgs: ChatTurn[],
      opts: Record<string, unknown>,
    ) => { input_ids: { dims: number[] } } & Record<string, unknown>;
    decode: (ids: unknown, opts?: Record<string, unknown>) => string;
  };

  let renderedPrompt: string;
  try {
    renderedPrompt = tok.apply_chat_template(conversation, {
      ...(includeTools ? { tools: TOOL_SCHEMAS } : {}),
      tokenize: false,
      add_generation_prompt: true,
      enable_thinking: enableThinking,
    }) as unknown as string;
  } catch {
    renderedPrompt = tok.apply_chat_template(conversation, {
      tokenize: false,
      add_generation_prompt: true,
    }) as unknown as string;
  }

  const inputs = (tokenizer as unknown as (text: string) => {
    input_ids: { dims: number[]; slice?: (a: unknown, b: unknown[]) => unknown };
    attention_mask?: { slice?: (a: unknown, b: unknown[]) => unknown };
  } & Record<string, unknown>)(renderedPrompt);

  const promptLen = inputs.input_ids.dims[1] ?? 0;

  let rawAccumulated = '';
  let chunkCount = 0;
  const startedAt = performance.now();
  let firstTokenAt: number | null = null;

  const streamer = new TextStreamer(tokenizer, {
    skip_prompt: true,
    skip_special_tokens: false,
    callback_function: (chunk: string) => {
      if (firstTokenAt === null) firstTokenAt = performance.now();
      rawAccumulated += chunk;
      chunkCount += 1;
      onStream(rawAccumulated, chunkCount, Math.max(1, performance.now() - firstTokenAt));
    },
  });

  stoppingCriteria = new InterruptableStoppingCriteria();

  const genFn = (model as unknown as {
    generate: (opts: Record<string, unknown>) => Promise<{ dims?: number[]; slice: (a: unknown, b: unknown[]) => unknown }>;
  }).generate.bind(model);

  const outputTokens = await genFn({
    ...inputs,
    max_new_tokens: enableThinking ? 640 : 340,
    do_sample: true,
    temperature: 0.25,
    top_k: 40,
    repetition_penalty: 1.1,
    stopping_criteria: stoppingCriteria,
    streamer,
  });

  const finishedAt = performance.now();
  const totalMs = Math.max(1, finishedAt - startedAt);
  const decodeMs = Math.max(1, firstTokenAt !== null ? finishedAt - firstTokenAt : totalMs);
  const totalSeqLen = outputTokens?.dims?.[1];
  const decodedTokens =
    typeof totalSeqLen === 'number' && totalSeqLen > promptLen
      ? totalSeqLen - promptLen
      : Math.max(chunkCount, 1);

  if (!rawAccumulated.trim() && outputTokens && typeof outputTokens.slice === 'function') {
    const sliced = outputTokens.slice(null, [promptLen, null]);
    rawAccumulated = tok.decode(sliced, { skip_special_tokens: false });
  }

  return { raw: rawAccumulated, decodedTokens, decodeMs, totalMs };
}

function requestToolExecution(call: ParsedToolCall): Promise<unknown> {
  const callId = `tc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return new Promise((resolve) => {
    pendingToolResolvers.set(callId, resolve);
    post({ type: 'tool_request', callId, name: call.name, arguments: call.arguments });
  });
}

async function runChatTurn(history: ChatTurn[], mode: DocentMode, enableThinking: boolean): Promise<void> {
  if (!model || !tokenizer) {
    post({ type: 'error', error: 'Load the model before sending a message.' });
    return;
  }
  if (isBusy) return;
  isBusy = true;
  post({ type: 'status', status: 'generating' });

  const conversation: ChatTurn[] = [
    { role: 'system', content: getSystemPrompt(mode) },
    ...history.slice(-8),
  ];

  const allThinking: string[] = [];
  let finalText = '';
  let totalTokens = 0;
  let totalDecodeMs = 0;
  let totalElapsedMs = 0;

  try {
    // Up to 2 tool-calling rounds, followed by a guaranteed synthesis pass without tool schemas.
    for (let round = 0; round < 3; round++) {
      const includeTools = round < 2;
      let streamPrefix = '';
      const { raw, decodedTokens, decodeMs, totalMs } = await generateOnce(
        conversation,
        enableThinking,
        includeTools,
        (acc, count, ms) => {
          const sanitized = sanitizeStreamingText(acc);
          const liveTps = Number(((count / ms) * 1000).toFixed(1));
          post({
            type: 'stream',
            round,
            content: sanitized.display,
            inToolCall: sanitized.inToolCall,
            inThinking: sanitized.inThinking,
            tokPerSec: liveTps,
            tokens: totalTokens + count,
          });
          streamPrefix = sanitized.display;
        },
      );
      totalTokens += decodedTokens;
      totalDecodeMs += decodeMs;
      totalElapsedMs += totalMs;

      const parsed = parseLfm3Output(raw);
      if (parsed.thinking) allThinking.push(parsed.thinking);

      if (!includeTools || parsed.toolCalls.length === 0) {
        finalText = parsed.content || streamPrefix;
        break;
      }

      // Notify UI that this round emitted tool calls (so TTS waits for final answer round)
      post({ type: 'round_tool_call', round });

      conversation.push({
        role: 'assistant',
        content: parsed.content,
        tool_calls: parsed.toolCalls.map((tc) => ({
          type: 'function',
          function: { name: tc.name, arguments: tc.arguments },
        })),
      });

      for (const tc of parsed.toolCalls) {
        const result = await requestToolExecution(tc);
        conversation.push({ role: 'tool', content: JSON.stringify(result) });
      }
    }

    post({
      type: 'done',
      content: finalText.trim() || 'Updated the 3D scene based on your request.',
      thinking: allThinking.join('\n').trim(),
      tokens: totalTokens,
      latencyMs: Math.round(totalElapsedMs),
      tokPerSec: Number(((totalTokens / Math.max(1, totalDecodeMs)) * 1000).toFixed(1)),
    });
    post({ type: 'status', status: 'ready', modelId: loadedModelId });
  } catch (err) {
    post({ type: 'error', error: err instanceof Error ? err.message : String(err) });
    post({ type: 'status', status: 'ready', modelId: loadedModelId });
  } finally {
    isBusy = false;
  }
}

self.onmessage = async (event: MessageEvent<WorkerMessageIn>) => {
  const msg = event.data;
  switch (msg.type) {
    case 'probe': {
      const result = await checkWebGpu();
      post({ type: 'probe_result', ...result });
      break;
    }
    case 'load':
      if (msg.modelId) await loadModel(msg.modelId, msg.dtype ?? 'q4f16');
      break;
    case 'chat':
      if (msg.messages) await runChatTurn(msg.messages, msg.mode ?? 'explore', Boolean(msg.enableThinking));
      break;
    case 'tool_result':
      if (msg.callId && pendingToolResolvers.has(msg.callId)) {
        const resolve = pendingToolResolvers.get(msg.callId)!;
        pendingToolResolvers.delete(msg.callId);
        resolve(msg.result);
      }
      break;
    case 'stop':
      stoppingCriteria.interrupt();
      break;
    case 'dispose':
      await disposeModel();
      post({ type: 'status', status: 'idle' });
      break;
  }
};
