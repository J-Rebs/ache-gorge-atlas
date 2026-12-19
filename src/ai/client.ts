import type {
  AcheStructureData,
  DocentMode,
  GenerationStats,
  LiteraturePaper,
  ModelStatus,
  SceneLayersState,
  ScienceTelemetryData,
  ToolCallEvent,
} from '../types.ts';
import {
  MODEL_PRESETS,
  buildScienceSlice,
  extractPmids,
  searchLiterature,
} from './tools.ts';

export interface LfmClientCallbacks {
  onStatus: (status: ModelStatus, info?: { modelId?: string; progress?: number; detail?: string; error?: string; adapterName?: string; lowVram?: boolean }) => void;
  onStream: (text: string, state: { round: number; inToolCall: boolean; inThinking: boolean; tokPerSec?: number; tokens?: number }) => void;
  onRoundToolCall?: (round: number) => void;
  onToolEvent: (event: ToolCallEvent) => void;
  onDone: (payload: {
    content: string;
    thinking: string;
    pmids: string[];
    sources: LiteraturePaper[];
    stats: GenerationStats;
  }) => void;
  onError: (error: string) => void;
  onFocusRegion: (regionId: string) => boolean;
  onHighlightResidues: (residues: string[]) => void;
  onSetLayers: (layers: Partial<SceneLayersState>) => void;
  onLiteratureHit: (papers: LiteraturePaper[]) => void;
}

export interface SimpleTurn {
  role: 'user' | 'assistant';
  content: string;
}

export class LfmClient {
  private worker: Worker;
  private structure: AcheStructureData;
  private telemetry: ScienceTelemetryData;
  private literature: LiteraturePaper[];
  private cb: LfmClientCallbacks;
  private currentPresetId = MODEL_PRESETS[0].id;
  private status: ModelStatus = 'idle';
  private turnSources = new Map<string, LiteraturePaper>();

  constructor(
    structure: AcheStructureData,
    telemetry: ScienceTelemetryData,
    literature: LiteraturePaper[],
    callbacks: LfmClientCallbacks,
  ) {
    this.structure = structure;
    this.telemetry = telemetry;
    this.literature = literature;
    this.cb = callbacks;
    this.worker = this.spawnWorker();
  }

  private spawnWorker(): Worker {
    const w = new Worker(new URL('./lfmWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (event: MessageEvent<Record<string, unknown>>) => {
      this.handleWorkerMessage(event.data);
    };
    w.onerror = (err) => {
      this.status = 'error';
      this.cb.onStatus('error', { error: err.message || 'Web Worker crashed while initializing WebGPU.' });
    };
    w.postMessage({ type: 'probe' });
    return w;
  }

  getStatus(): ModelStatus {
    return this.status;
  }

  getModelId(): string {
    return this.currentPresetId;
  }

  loadModel(presetId: string): void {
    const preset = MODEL_PRESETS.find((p) => p.id === presetId) ?? MODEL_PRESETS[0];
    this.currentPresetId = preset.id;
    this.status = 'downloading';
    this.cb.onStatus('downloading', { modelId: preset.id, progress: 0, detail: 'Initializing WebGPU worker…' });
    this.worker.postMessage({ type: 'load', modelId: preset.id, dtype: preset.dtype });
  }

  cancelLoad(): void {
    this.worker.terminate();
    this.status = 'idle';
    this.cb.onStatus('idle', { progress: 0, detail: 'Download cancelled' });
    this.worker = this.spawnWorker();
  }

  sendMessage(history: SimpleTurn[], mode: DocentMode, enableThinking: boolean): void {
    this.turnSources.clear();
    this.worker.postMessage({ type: 'chat', messages: history, mode, enableThinking });
  }

  unloadModel(): void {
    this.worker.postMessage({ type: 'dispose' });
  }

  stop(): void {
    this.worker.postMessage({ type: 'stop' });
  }

  dispose(): void {
    this.worker.postMessage({ type: 'dispose' });
    this.worker.terminate();
  }

  private handleWorkerMessage(msg: Record<string, unknown>): void {
    const type = String(msg.type);

    if (type === 'probe_result') {
      const supported = Boolean(msg.supported);
      if (!supported) {
        this.status = 'unsupported';
        this.cb.onStatus('unsupported', { error: String(msg.reason ?? 'WebGPU unavailable.') });
      } else {
        this.cb.onStatus('idle', {
          adapterName: String(msg.adapterName ?? 'WebGPU'),
          lowVram: Boolean(msg.lowVram),
        });
      }
      return;
    }

    if (type === 'status') {
      const st = msg.status as ModelStatus;
      this.status = st;
      this.cb.onStatus(st, {
        modelId: typeof msg.modelId === 'string' ? msg.modelId : undefined,
        progress: typeof msg.progress === 'number' ? msg.progress : undefined,
        detail: typeof msg.detail === 'string' ? msg.detail : undefined,
        error: typeof msg.error === 'string' ? msg.error : undefined,
        adapterName: typeof msg.adapterName === 'string' ? msg.adapterName : undefined,
      });
      return;
    }

    if (type === 'progress') {
      this.cb.onStatus('downloading', {
        progress: typeof msg.progress === 'number' ? msg.progress : undefined,
        detail: typeof msg.detail === 'string' ? msg.detail : undefined,
      });
      return;
    }

    if (type === 'round_tool_call') {
      this.cb.onRoundToolCall?.(Number(msg.round ?? 0));
      return;
    }

    if (type === 'stream') {
      this.cb.onStream(String(msg.content ?? ''), {
        round: Number(msg.round ?? 0),
        inToolCall: Boolean(msg.inToolCall),
        inThinking: Boolean(msg.inThinking),
        tokPerSec: typeof msg.tokPerSec === 'number' ? msg.tokPerSec : undefined,
        tokens: typeof msg.tokens === 'number' ? msg.tokens : undefined,
      });
      return;
    }

    if (type === 'tool_request') {
      const callId = String(msg.callId);
      const name = String(msg.name);
      const args = (msg.arguments ?? {}) as Record<string, unknown>;
      const result = this.executeTool(name, args);
      this.worker.postMessage({ type: 'tool_result', callId, result });
      return;
    }

    if (type === 'done') {
      const content = String(msg.content ?? '');
      const thinking = String(msg.thinking ?? '');
      const pmids = extractPmids(content);
      const verifiedPmids: string[] = [];
      for (const pmid of pmids) {
        const hit = this.literature.find((p) => p.pmid === pmid);
        if (hit) {
          this.turnSources.set(pmid, hit);
          verifiedPmids.push(pmid);
        }
      }
      const preset = MODEL_PRESETS.find((p) => p.id === this.currentPresetId) ?? MODEL_PRESETS[0];
      // Only return PMIDs verified against the curated literature bundle (never authenticate fabricated IDs).
      const allPmids = Array.from(new Set([...verifiedPmids, ...this.turnSources.keys()]));
      this.cb.onDone({
        content,
        thinking,
        pmids: allPmids,
        sources: Array.from(this.turnSources.values()),
        stats: {
          modelLabel: preset.shortLabel,
          source: 'lfm',
          tokPerSec: typeof msg.tokPerSec === 'number' ? msg.tokPerSec : undefined,
          tokens: typeof msg.tokens === 'number' ? msg.tokens : undefined,
          latencyMs: typeof msg.latencyMs === 'number' ? msg.latencyMs : undefined,
        },
      });
      return;
    }

    if (type === 'error') {
      this.cb.onError(String(msg.error ?? 'Unknown inference error.'));
    }
  }

  private executeTool(name: string, args: Record<string, unknown>): Record<string, unknown> {
    if (name === 'focus_region') {
      const regionId = String(args.region_id ?? 'overview');
      const ok = this.cb.onFocusRegion(regionId);
      const region = this.structure.regions.find((r) => r.id === regionId);
      this.cb.onToolEvent({
        name,
        args,
        summary: region ? `Focused ${region.title} (${region.depthAngstrom})` : `Focused ${regionId}`,
      });
      return ok && region
        ? { ok: true, region_id: region.id, title: region.title, depth: region.depthAngstrom, summary: region.summary, residues: region.highlightResidues }
        : { ok: false, error: `Unknown region_id: ${regionId}` };
    }

    if (name === 'highlight_residues') {
      const residues = Array.isArray(args.residues) ? args.residues.map((r) => String(r)) : typeof args.residues === 'string' ? [args.residues] : [];
      this.cb.onHighlightResidues(residues);
      this.cb.onToolEvent({ name, args, summary: `Highlighted ${residues.join(', ')}` });
      const details = this.structure.residues
        .filter((r) => residues.some((q) => q.toUpperCase().replace(/[^A-Z0-9]/g, '') === r.id.toUpperCase()))
        .map((r) => ({ id: r.id, uniprot: r.uniprotResi, role: r.role, note: r.note }));
      return { ok: true, highlighted: details };
    }

    if (name === 'set_visual_layers') {
      const partial: Partial<SceneLayersState> = {};
      const labels: string[] = [];
      if (typeof args.show_ligand === 'boolean') { partial.showLigand = args.show_ligand; labels.push(args.show_ligand ? 'drug on' : 'apo gorge'); }
      if (typeof args.show_waters === 'boolean') { partial.showWaters = args.show_waters; labels.push(args.show_waters ? 'waters on' : 'waters off'); }
      if (typeof args.show_interactions === 'boolean') { partial.showInteractions = args.show_interactions; labels.push(args.show_interactions ? 'contacts on' : 'contacts off'); }
      if (typeof args.show_gorge_surface === 'boolean') { partial.showGorgeSurface = args.show_gorge_surface; labels.push(args.show_gorge_surface ? 'gorge on' : 'gorge off'); }
      if (typeof args.show_labels === 'boolean') { partial.showLabels = args.show_labels; labels.push(args.show_labels ? 'labels on' : 'labels off'); }
      if (typeof args.show_dimer === 'boolean') { partial.showDimer = args.show_dimer; labels.push(args.show_dimer ? 'dimer on' : 'dimer off'); }
      if (typeof args.show_ptms === 'boolean') { partial.showPtms = args.show_ptms; labels.push(args.show_ptms ? 'PTMs on' : 'PTMs off'); }
      if (typeof args.cpk_colors === 'boolean') { partial.cpkColors = args.cpk_colors; labels.push(args.cpk_colors ? 'CPK on' : 'theme colors'); }
      this.cb.onSetLayers(partial);
      this.cb.onToolEvent({ name, args, summary: `Layers: ${labels.join(', ') || 'updated'}` });
      return { ok: true, updated: partial };
    }

    if (name === 'search_literature') {
      const query = String(args.query ?? '');
      const regionId = typeof args.region_id === 'string' ? args.region_id : undefined;
      const hits = searchLiterature(this.literature, query, regionId, 3);
      for (const h of hits) this.turnSources.set(h.pmid, h);
      if (hits.length > 0) this.cb.onLiteratureHit(hits);
      this.cb.onToolEvent({
        name,
        args,
        summary: hits.length > 0 ? `Retrieved ${hits.length} PubMed ${hits.length === 1 ? 'paper' : 'papers'}` : 'No matching paper in local bundle',
      });
      return hits.length > 0
        ? { ok: true, papers: hits.map((p) => ({ pmid: p.pmid, year: p.year, journal: p.journal, title: p.title, takeaway: p.keyTakeaway })) }
        : { ok: true, papers: [], out_of_scope: true, note: 'No matching papers in the local ${this.literature.length}-paper bundle. Do NOT invent citations.' };
    }

    if (name === 'get_science_data') {
      const topic = String(args.topic ?? 'gorge_overview');
      const slice = buildScienceSlice(topic, this.structure, this.telemetry);
      this.cb.onToolEvent({ name, args, summary: `Loaded ${topic.replace(/_/g, ' ')}` });
      return slice;
    }

    return { ok: false, error: `Unknown tool: ${name}` };
  }
}
