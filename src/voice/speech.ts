export type VoicePreset = 'female' | 'male';

export type NeuralVoiceId = 'F1' | 'F2' | 'F3' | 'M1' | 'M2' | 'M3';

export type NeuralVoiceStatus = 'idle' | 'downloading' | 'ready' | 'error';

export interface NeuralVoiceOption {
  id: NeuralVoiceId;
  gender: VoicePreset;
  label: string;
  speed: number;
}

export const NEURAL_VOICES: NeuralVoiceOption[] = [
  { id: 'F2', gender: 'female', label: 'Female · Warm & Bright', speed: 1.06 },
  { id: 'F1', gender: 'female', label: 'Female · Calm & Friendly', speed: 1.04 },
  { id: 'F3', gender: 'female', label: 'Female · Lively', speed: 1.08 },
  { id: 'M2', gender: 'male', label: 'Male · Warm & Light', speed: 1.06 },
  { id: 'M1', gender: 'male', label: 'Male · Crisp & Friendly', speed: 1.07 },
  { id: 'M3', gender: 'male', label: 'Male · Upbeat', speed: 1.08 },
];

const RESIDUE_EXPANSIONS: [RegExp, string][] = [
  [/\bSer\s*203\b/gi, 'Serine 203'],
  [/\bHis\s*447\b/gi, 'Histidine 447'],
  [/\bGlu\s*334\b/gi, 'Glutamate 334'],
  [/\bGlu\s*202\b/gi, 'Glutamate 202'],
  [/\bTrp\s*286\b/gi, 'Tryptophan 286'],
  [/\bTrp\s*86\b/gi, 'Tryptophan 86'],
  [/\bTrp\s*236\b/gi, 'Tryptophan 236'],
  [/\bTrp\s*439\b/gi, 'Tryptophan 439'],
  [/\bPhe\s*295\b/gi, 'Phenylalanine 295'],
  [/\bPhe\s*297\b/gi, 'Phenylalanine 297'],
  [/\bPhe\s*338\b/gi, 'Phenylalanine 338'],
  [/\bTyr\s*337\b/gi, 'Tyrosine 337'],
  [/\bTyr\s*341\b/gi, 'Tyrosine 341'],
  [/\bTyr\s*124\b/gi, 'Tyrosine 124'],
  [/\bTyr\s*133\b/gi, 'Tyrosine 133'],
  [/\bTyr\s*449\b/gi, 'Tyrosine 449'],
  [/\bTyr\s*72\b/gi, 'Tyrosine 72'],
  [/\bAsp\s*74\b/gi, 'Aspartate 74'],
  [/\bGly\s*121\b/gi, 'Glycine 121'],
  [/\bGly\s*122\b/gi, 'Glycine 122'],
  [/\bAla\s*204\b/gi, 'Alanine 204'],
  [/\bHOH\s*931\b/gi, 'water 931'],
  [/\bHOH\s*953\b/gi, 'water 953'],
  [/\bHOH\s*856\b/gi, 'water 856'],
  [/\bHOH\s*793\b/gi, 'water 793'],
  [/\bE20\b/g, 'donepezil'],
];

/**
 * Clean markdown, citations, and biochemistry shorthand for natural speech delivery.
 */
export function formatForSpeech(text: string): string {
  if (!text) return '';
  let s = text;

  // Strip inline citations like [PMID:23035744]
  s = s.replace(/\[?\bPMID[:\s]*[0-9]{6,9}\b\]?/gi, '');
  s = s.replace(/\(\s*,?\s*\)/g, '');

  // Strip markdown formatting
  s = s.replace(/```[\s\S]*?```/g, ' ');
  s = s.replace(/`([^`]+)`/g, '$1');
  s = s.replace(/\*\*(.+?)\*\*/g, '$1');
  s = s.replace(/\*(.+?)\*/g, '$1');
  s = s.replace(/^#{1,6}\s+/gm, '');
  s = s.replace(/^>\s*/gm, '');
  s = s.replace(/[_~]/g, '');

  // Expand units and chemistry terms
  s = s.replace(/(\d+)\s*[–-]\s*(\d+)\s*Å/g, '$1 to $2 angstroms');
  s = s.replace(/(\d+(?:\.\d+)?)\s*Å/g, '$1 angstroms');
  s = s.replace(/Å²/g, 'square angstroms');
  s = s.replace(/Å/g, 'angstroms');
  s = s.replace(/(\d+(?:\.\d+)?)\s*×/g, '$1 times');
  s = s.replace(/×/g, 'times');
  s = s.replace(/\s*↔\s*/g, ' to ');
  s = s.replace(/\s*→\s*/g, ', then ');
  s = s.replace(/\s*[—–]\s*/g, ', ');
  s = s.replace(/\s*·\s*/g, ', ');

  s = s.replace(/\bcation[–-\s]*π\b/gi, 'cation pi');
  s = s.replace(/π[–-\s]*π/g, 'pi pi');
  s = s.replace(/π/g, 'pi');
  s = s.replace(/\bIC50\b/gi, 'I C 50');
  s = s.replace(/\b(\d+(?:\.\d+)?)\s*nM\b/g, '$1 nanomolar');
  s = s.replace(/\bBChE\b/g, 'butyrylcholinesterase');
  s = s.replace(/\bAChE\b/g, 'acetylcholinesterase');
  s = s.replace(/\bACh\b/g, 'acetylcholine');
  s = s.replace(/\bPAS\b/g, 'peripheral site');
  s = s.replace(/\bCAS\b/g, 'catalytic site');
  s = s.replace(/\b4EY7\b/gi, 'four E Y seven');

  for (const [rx, replacement] of RESIDUE_EXPANSIONS) {
    s = s.replace(rx, replacement);
  }

  s = s.replace(/\.(OG|NE2|ND1|OE1|OE2|OH|N)\b/g, '');
  s = s.replace(/\s+([,.;!?])/g, '$1');
  s = s.replace(/([,;:]){2,}/g, ',');
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}

/**
 * Split a growing streaming text buffer into complete speakable sentences + remainder.
 */
export function extractCompleteSentences(buffer: string): { ready: string[]; remainder: string } {
  const ready: string[] = [];
  let start = 0;

  for (let i = 0; i < buffer.length; i++) {
    const ch = buffer[i];
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;

    const next = buffer[i + 1];
    if (next === undefined || !/\s/.test(next)) continue;

    const sliceBefore = buffer.slice(start, i + 1).trim();
    if (/\b(?:e\.g|i\.e|vs|Dr|Prof|Fig|et al|ca|approx)\.$/i.test(sliceBefore)) continue;

    if (sliceBefore.length >= 2) {
      ready.push(sliceBefore);
    }
    start = i + 1;
    while (start < buffer.length && /\s/.test(buffer[start])) {
      start++;
    }
    i = start - 1;
  }

  return {
    ready,
    remainder: buffer.slice(start),
  };
}

const DEEP_OR_ROBOTIC_BLOCKLIST = [
  'alex',
  'fred',
  'ralph',
  'bruce',
  'albert',
  'grandpa',
  'reed',
  'bahh',
  'rocko',
  'eddy',
  'junior',
  'boing',
  'whisper',
  'bad news',
  'good news',
  'zarvox',
  'trinoids',
  'organ',
  'bells',
  'cellos',
  'jester',
  'superstar',
  'wobble',
];

const PREFERRED_FEMALE = [
  'ava',
  'allison',
  'samantha',
  'aria',
  'karen',
  'tessa',
  'moira',
  'serena',
  'susan',
  'victoria',
  'google us english',
  'google uk english female',
];

const PREFERRED_BRIGHT_MALE = [
  'daniel',
  'jamie',
  'evan',
  'aaron',
  'nathan',
  'oliver',
  'ryan',
  'guy',
  'google uk english male',
  'arthur',
  'gordon',
  'lee',
  'tom',
];

export interface VoiceTuning {
  rate: number;
  pitch: number;
}

/**
 * Natural un-warped fallback tuning for Web Speech API (pitch === 1.0 avoids metallic formant distortion).
 */
export function getVoiceTuning(preset: VoicePreset): VoiceTuning {
  return preset === 'female'
    ? { rate: 1.03, pitch: 1.0 }
    : { rate: 1.04, pitch: 1.0 };
}

function qualityScore(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let score = 0;
  if (n.includes('enhanced') || n.includes('premium') || n.includes('natural')) score += 100;
  if (n.includes('neural') || n.includes('siri') || n.includes('google')) score += 60;
  return score;
}

export function pickVoice(preset: VoicePreset, voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const english = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length > 0 ? english : voices;
  if (pool.length === 0) return null;

  const nonRobotic = pool.filter((v) => !DEEP_OR_ROBOTIC_BLOCKLIST.some((b) => v.name.toLowerCase().includes(b)));
  const safePool = nonRobotic.length > 0 ? nonRobotic : pool;
  const preferred = preset === 'female' ? PREFERRED_FEMALE : PREFERRED_BRIGHT_MALE;

  const ranked = [...safePool].sort((a, b) => {
    const qa = qualityScore(a);
    const qb = qualityScore(b);
    const pa = preferred.findIndex((p) => a.name.toLowerCase().includes(p));
    const pb = preferred.findIndex((p) => b.name.toLowerCase().includes(p));
    const sa = qa + (pa === -1 ? 0 : 40 - pa);
    const sb = qb + (pb === -1 ? 0 : 40 - pb);
    return sb - sa;
  });

  return ranked[0] ?? pool[0];
}

// Minimal local SpeechRecognition typing
interface MinimalSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface MinimalSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: MinimalSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => MinimalSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface NeuralStatusInfo {
  status: NeuralVoiceStatus;
  device?: 'webgpu' | 'wasm';
  progress?: number;
  detail?: string;
  error?: string;
}

interface SynthJob {
  epoch: number;
  text: string;
  voiceId: NeuralVoiceId;
  speed: number;
}

export class VoiceController {
  private neuralVoiceId: NeuralVoiceId = 'F2';
  private enabled = true;
  private voices: SpeechSynthesisVoice[] = [];
  private speaking = false;
  private listening = false;
  private recognition: MinimalSpeechRecognition | null = null;
  private streamedCursor = 0;

  // Browser SpeechSynthesis queue (fallback before neural voice loads)
  private fallbackQueue: string[] = [];
  private fallbackActive = false;

  // Supertonic-2 neural TTS worker + AudioContext pipeline
  private ttsWorker: Worker | null = null;
  private neuralStatus: NeuralVoiceStatus = 'idle';
  private neuralDevice: 'webgpu' | 'wasm' | null = null;
  private neuralProgress = 0;
  private neuralDetail = '';
  private neuralError = '';

  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private generationEpoch = 0;
  private nextReqId = 1;
  private synthQueue: SynthJob[] = [];
  private synthInFlight = false;
  private playbackQueue: { epoch: number; pcm: Float32Array; sampleRate: number }[] = [];
  private playbackActive = false;
  private reqEpochMap = new Map<number, number>();

  private onSpeakingChange?: (speaking: boolean) => void;
  private onListeningChange?: (listening: boolean) => void;
  private onNeuralStatusChange?: (info: NeuralStatusInfo) => void;
  private onIdleCallback?: () => void;

  constructor(opts: {
    neuralVoiceId?: NeuralVoiceId;
    enabled?: boolean;
    onSpeakingChange?: (speaking: boolean) => void;
    onListeningChange?: (listening: boolean) => void;
    onNeuralStatusChange?: (info: NeuralStatusInfo) => void;
  } = {}) {
    if (opts.neuralVoiceId) this.neuralVoiceId = opts.neuralVoiceId;
    if (opts.enabled !== undefined) this.enabled = opts.enabled;
    this.onSpeakingChange = opts.onSpeakingChange;
    this.onListeningChange = opts.onListeningChange;
    this.onNeuralStatusChange = opts.onNeuralStatusChange;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.refreshVoices();
      window.speechSynthesis.addEventListener('voiceschanged', () => this.refreshVoices());
    }
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    this.voices = window.speechSynthesis.getVoices();
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!this.audioCtx) {
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private ensureWorker(): Worker {
    if (this.ttsWorker) return this.ttsWorker;
    this.ttsWorker = new Worker(new URL('./ttsWorker.ts', import.meta.url), { type: 'module' });
    this.ttsWorker.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
      this.handleTtsWorkerMessage(event.data);
    };
    this.ttsWorker.onerror = (err) => {
      this.neuralStatus = 'error';
      this.neuralError = err.message || 'Neural voice worker failed.';
      this.onNeuralStatusChange?.({ status: 'error', error: this.neuralError });
    };
    return this.ttsWorker;
  }

  private handleTtsWorkerMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type);

    if (type === 'status') {
      this.neuralStatus = msg.status as NeuralVoiceStatus;
      if (msg.device === 'webgpu' || msg.device === 'wasm') this.neuralDevice = msg.device;
      if (typeof msg.progress === 'number') this.neuralProgress = msg.progress;
      if (typeof msg.detail === 'string') this.neuralDetail = msg.detail;
      if (typeof msg.error === 'string') this.neuralError = msg.error;
      if (this.neuralStatus === 'ready') {
        this.neuralProgress = 100;
        this.neuralError = '';
      }
      this.onNeuralStatusChange?.({
        status: this.neuralStatus,
        device: this.neuralDevice ?? undefined,
        progress: this.neuralProgress,
        detail: this.neuralDetail,
        error: this.neuralError || undefined,
      });
      return;
    }

    if (type === 'progress') {
      if (typeof msg.progress === 'number') this.neuralProgress = msg.progress;
      if (typeof msg.detail === 'string') this.neuralDetail = msg.detail;
      this.onNeuralStatusChange?.({
        status: 'downloading',
        progress: this.neuralProgress,
        detail: this.neuralDetail,
      });
      return;
    }

    if (type === 'audio') {
      const reqId = Number(msg.reqId);
      const epoch = this.reqEpochMap.get(reqId);
      this.reqEpochMap.delete(reqId);
      this.synthInFlight = false;
      if (epoch === this.generationEpoch && msg.pcm instanceof Float32Array) {
        this.playbackQueue.push({
          epoch,
          pcm: msg.pcm,
          sampleRate: typeof msg.sampleRate === 'number' ? msg.sampleRate : 44100,
        });
        this.pumpNeuralPlayback();
      }
      this.pumpNeuralSynth();
      return;
    }

    if (type === 'error') {
      const reqId = typeof msg.reqId === 'number' ? msg.reqId : null;
      if (reqId !== null) {
        this.reqEpochMap.delete(reqId);
        this.synthInFlight = false;
        this.pumpNeuralSynth();
      } else {
        this.neuralStatus = 'error';
        this.neuralError = String(msg.error ?? 'Neural TTS error');
        this.onNeuralStatusChange?.({ status: 'error', error: this.neuralError });
      }
    }
  }

  loadNeuralVoice(preferDevice: 'wasm' | 'webgpu' = 'wasm'): void {
    this.ensureAudioContext();
    const w = this.ensureWorker();
    this.neuralStatus = 'downloading';
    this.neuralProgress = 0;
    this.neuralDetail = preferDevice === 'wasm' ? 'Preparing neural voice (WASM)…' : 'Preparing neural voice (WebGPU)…';
    this.onNeuralStatusChange?.({ status: 'downloading', progress: 0, detail: this.neuralDetail });
    w.postMessage({ type: 'load', preferDevice });
  }

  cancelNeuralLoad(): void {
    if (this.ttsWorker) {
      this.ttsWorker.terminate();
      this.ttsWorker = null;
    }
    this.synthQueue = [];
    this.synthInFlight = false;
    this.reqEpochMap.clear();
    this.neuralStatus = 'idle';
    this.neuralProgress = 0;
    this.neuralDetail = 'Cancelled';
    this.onNeuralStatusChange?.({ status: 'idle', progress: 0, detail: 'Cancelled' });
  }

  getNeuralStatus(): NeuralStatusInfo {
    return {
      status: this.neuralStatus,
      device: this.neuralDevice ?? undefined,
      progress: this.neuralProgress,
      detail: this.neuralDetail,
      error: this.neuralError || undefined,
    };
  }

  getNeuralVoiceId(): NeuralVoiceId {
    return this.neuralVoiceId;
  }

  getPreset(): VoicePreset {
    return NEURAL_VOICES.find((v) => v.id === this.neuralVoiceId)?.gender ?? 'female';
  }

  setNeuralVoiceId(voiceId: NeuralVoiceId): void {
    this.neuralVoiceId = voiceId;
  }

  isTtsSupported(): boolean {
    return this.neuralStatus === 'ready' || (typeof window !== 'undefined' && 'speechSynthesis' in window);
  }

  isSttSupported(): boolean {
    return getSpeechRecognitionCtor() !== null;
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  isListening(): boolean {
    return this.listening;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stopSpeaking();
  }

  resetStream(): void {
    this.streamedCursor = 0;
  }

  feedStreamingText(fullText: string): void {
    if (!this.enabled || !this.isTtsSupported()) return;
    this.ensureAudioContext();
    const unconsumed = fullText.slice(this.streamedCursor);
    const { ready, remainder } = extractCompleteSentences(unconsumed);
    if (ready.length === 0) return;
    this.streamedCursor = fullText.length - remainder.length;
    for (const sentence of ready) {
      this.enqueueSentence(sentence);
    }
  }

  flushStreamingText(fullText: string): void {
    if (!this.enabled || !this.isTtsSupported()) return;
    const tail = fullText.slice(this.streamedCursor).trim();
    this.streamedCursor = fullText.length;
    if (tail) {
      this.enqueueSentence(tail);
    }
  }

  speakImmediate(text: string, onDone?: () => void): void {
    if (!this.isTtsSupported()) {
      onDone?.();
      return;
    }
    this.ensureAudioContext();
    this.stopSpeaking();
    this.onIdleCallback = onDone;
    const { ready, remainder } = extractCompleteSentences(text);
    const parts = [...ready, ...(remainder.trim() ? [remainder.trim()] : [])];
    if (parts.length === 0) {
      onDone?.();
      return;
    }
    for (const part of parts) {
      this.enqueueSentence(part);
    }
  }

  previewVoice(): void {
    const line =
      this.getPreset() === 'female'
        ? "Hi! I'm your guide to acetylcholinesterase. Let's take a quick flight into the twenty-angstrom gorge and see how donepezil locks right in."
        : "Hey there! Welcome to the molecular gorge. This enzyme breaks down over ten thousand signals a second, and donepezil slides right in to slow it down.";
    this.speakImmediate(line);
  }

  private enqueueSentence(raw: string): void {
    const cleaned = formatForSpeech(raw);
    if (!cleaned) return;

    if (this.neuralStatus === 'ready' && this.ttsWorker) {
      const opt = NEURAL_VOICES.find((v) => v.id === this.neuralVoiceId) ?? NEURAL_VOICES[0];
      this.synthQueue.push({
        epoch: this.generationEpoch,
        text: cleaned,
        voiceId: opt.id,
        speed: opt.speed,
      });
      this.setSpeaking(true);
      this.pumpNeuralSynth();
      return;
    }

    // Improved warm browser SpeechSynthesis fallback
    this.fallbackQueue.push(cleaned);
    if (!this.fallbackActive) {
      this.pumpFallbackQueue();
    }
  }

  private pumpNeuralSynth(): void {
    if (this.synthInFlight || !this.ttsWorker) return;
    while (this.synthQueue.length > 0 && this.synthQueue[0].epoch !== this.generationEpoch) {
      this.synthQueue.shift();
    }
    const job = this.synthQueue.shift();
    if (!job) {
      this.checkNeuralIdle();
      return;
    }
    const reqId = this.nextReqId++;
    this.reqEpochMap.set(reqId, job.epoch);
    this.synthInFlight = true;
    this.ttsWorker.postMessage({
      type: 'synthesize',
      reqId,
      text: job.text,
      voiceId: job.voiceId,
      speed: job.speed,
      steps: 5,
    });
  }

  private pumpNeuralPlayback(): void {
    if (this.playbackActive) return;
    while (this.playbackQueue.length > 0 && this.playbackQueue[0].epoch !== this.generationEpoch) {
      this.playbackQueue.shift();
    }
    const item = this.playbackQueue.shift();
    if (!item) {
      this.checkNeuralIdle();
      return;
    }

    const ctx = this.ensureAudioContext();
    if (!ctx) {
      this.checkNeuralIdle();
      return;
    }

    // Soft 8ms fade-in/out to prevent clicks between pipelined sentences
    const pcm = item.pcm;
    const fadeSamples = Math.min(Math.floor(item.sampleRate * 0.008), Math.floor(pcm.length / 4));
    for (let i = 0; i < fadeSamples; i++) {
      const g = i / fadeSamples;
      pcm[i] *= g;
      pcm[pcm.length - 1 - i] *= g;
    }

    const buf = ctx.createBuffer(1, pcm.length, item.sampleRate);
    buf.getChannelData(0).set(pcm);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    this.activeSource = src;
    this.playbackActive = true;
    this.setSpeaking(true);

    src.onended = () => {
      if (this.activeSource === src) this.activeSource = null;
      this.playbackActive = false;
      this.pumpNeuralPlayback();
    };
    src.start();
  }

  private checkNeuralIdle(): void {
    const busy = this.synthInFlight || this.synthQueue.length > 0 || this.playbackActive || this.playbackQueue.length > 0;
    if (!busy && !this.fallbackActive) {
      this.setSpeaking(false);
      const cb = this.onIdleCallback;
      this.onIdleCallback = undefined;
      cb?.();
    }
  }

  private pumpFallbackQueue(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const next = this.fallbackQueue.shift();
    if (!next) {
      this.fallbackActive = false;
      this.checkNeuralIdle();
      return;
    }

    this.fallbackActive = true;
    this.setSpeaking(true);

    const utter = new SpeechSynthesisUtterance(next);
    const voice = pickVoice(this.getPreset(), this.voices);
    if (voice) utter.voice = voice;
    const tuning = getVoiceTuning(this.getPreset());
    utter.rate = tuning.rate;
    utter.pitch = tuning.pitch;

    utter.onend = () => this.pumpFallbackQueue();
    utter.onerror = () => this.pumpFallbackQueue();
    window.speechSynthesis.speak(utter);
  }

  stopSpeaking(): void {
    this.generationEpoch += 1;
    this.synthQueue = [];
    this.playbackQueue = [];
    this.fallbackQueue = [];
    this.fallbackActive = false;
    this.playbackActive = false;
    this.streamedCursor = 0;
    this.onIdleCallback = undefined;

    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // Already ended
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.setSpeaking(false);
  }

  private setSpeaking(val: boolean): void {
    if (this.speaking === val) return;
    this.speaking = val;
    this.onSpeakingChange?.(val);
  }

  private setListening(val: boolean): void {
    if (this.listening === val) return;
    this.listening = val;
    this.onListeningChange?.(val);
  }

  startListening(handlers: {
    onInterim?: (text: string) => void;
    onFinal: (text: string) => void;
    onError?: (err: string) => void;
    onEnd?: () => void;
  }): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      handlers.onError?.('Voice input is not supported in this browser (try Chrome or Edge).');
      return false;
    }

    this.stopSpeaking();
    this.stopListening();

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;

    let finalTranscript = '';

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        const t = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalTranscript += t;
        } else {
          interim += t;
        }
      }
      if (interim.trim()) handlers.onInterim?.(interim.trim());
      if (finalTranscript.trim()) handlers.onInterim?.(finalTranscript.trim());
    };

    rec.onerror = (ev) => {
      if (ev.error && ev.error !== 'no-speech' && ev.error !== 'aborted') {
        handlers.onError?.(`Mic error: ${ev.error}`);
      }
    };

    rec.onend = () => {
      this.setListening(false);
      this.recognition = null;
      const clean = finalTranscript.trim();
      if (clean) handlers.onFinal(clean);
      handlers.onEnd?.();
    };

    this.recognition = rec;
    this.setListening(true);
    try {
      rec.start();
      return true;
    } catch {
      this.setListening(false);
      this.recognition = null;
      return false;
    }
  }

  stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Ignore
      }
      this.recognition = null;
    }
    this.setListening(false);
  }

  dispose(): void {
    this.stopListening();
    this.stopSpeaking();
    if (this.ttsWorker) {
      this.ttsWorker.postMessage({ type: 'dispose' });
      this.ttsWorker.terminate();
      this.ttsWorker = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }
}
