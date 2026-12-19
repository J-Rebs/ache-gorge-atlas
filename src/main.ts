import './styles/theme.css';
import { AcheScene } from './scene/AcheScene.ts';
import { LfmClient, partitionCitationSources } from './ai/client.ts';
import {
  applyThemeState,
  escapeHtml,
  readThemeState,
  safeHttpUrl,
  subscribeThemeChanges,
  toggleColorMode,
} from './theme.ts';
import {
  EXPLORE_STARTER_PROMPTS,
  LAB_STARTER_PROMPTS,
  MODEL_PRESETS,
  PLAIN_REGION_STORY,
  searchLiterature,
} from './ai/tools.ts';
import {
  NEURAL_VOICES,
  VoiceController,
  type NeuralVoiceId,
  type NeuralVoiceStatus,
} from './voice/speech.ts';
import type {
  AcheStructureData,
  ChatMessage,
  ColorMode,
  DocentMode,
  GenerationStats,
  LiteraturePaper,
  ModelStatus,
  SceneLayersState,
  SceneSelection,
  ScienceTelemetryData,
  ThemeFamily,
  ThemeKey,
  ToolCallEvent,
} from './types.ts';

type DockTab = 'interactions' | 'chemistry' | 'genomics' | 'literature';
type MobileSheet = 'none' | 'docent' | 'stops' | 'data';

interface AppState {
  themeFamily: ThemeFamily;
  colorMode: ColorMode;
  docentMode: DocentMode;
  activeRegionId: string;
  selection: SceneSelection | null;
  hasCustomHighlight: boolean;
  layers: SceneLayersState;
  autoRotate: boolean;
  dockTab: DockTab;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  dockCollapsed: boolean;
  upgradeOpen: boolean;
  mobileSheet: MobileSheet;
  storyPlaying: boolean;
  highlightedPmids: Set<string>;
  // Voice state
  voiceEnabled: boolean;
  neuralVoiceId: NeuralVoiceId;
  neuralStatus: NeuralVoiceStatus;
  neuralDevice: string;
  neuralPreferDevice: 'wasm' | 'webgpu';
  neuralProgress: number;
  neuralDetail: string;
  neuralError: string;
  isSpeaking: boolean;
  isListening: boolean;
  // LFM3 state
  modelId: string;
  modelStatus: ModelStatus;
  modelProgress: number;
  modelDetail: string;
  adapterName: string;
  lowVram: boolean;
  modelError: string;
  lastStats: GenerationStats | null;
  enableThinking: boolean;
  messages: ChatMessage[];
}

function safeReadStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function withFocusPreserved(fn: () => void): void {
  const active = document.activeElement as HTMLElement | null;
  const focusId = active?.id || '';
  fn();
  if (focusId) {
    const next = document.getElementById(focusId);
    if (next && typeof next.focus === 'function') next.focus();
  }
}

function renderMessageText(text: string, mode: DocentMode, validPmids?: Set<string>): string {
  let s = text;
  if (mode === 'explore') {
    s = s.replace(/\s*\[?\bPMID[:\s]*[0-9]{6,9}\b\]?/gi, '');
  }
  const safe = escapeHtml(s);
  const withBold = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  if (mode === 'explore') return withBold;
  return withBold.replace(
    /\[?PMID[:\s]*([0-9]{6,9})\]?/gi,
    (_m, pmid: string) => {
      if (validPmids && !validPmids.has(pmid)) {
        return `<span class="pmid-unverified" title="Not present in the verified literature bundle">[unverified ref: PMID:${pmid}]</span>`;
      }
      return `<button type="button" class="pmid-inline" data-pmid="${pmid}">PMID:${pmid}</button>`;
    },
  );
}

function renderDonepezilSvg(): string {
  // Stereochemistry check at C8 (104,50): prio 1 = C=O (top-left), 2 = indanone CH2 (bottom-left),
  // 3 = exocyclic C10-piperidine (right, hashed/away), 4 = H (wedge/toward).
  // 1 -> 2 -> 3 goes counterclockwise with H in FRONT => true (R)-donepezil.
  return `
    <svg class="chem-2d-svg" viewBox="0 0 326 112" role="img" aria-label="2D chemical schematic of (R)-donepezil with hashed C8-C10 bond showing correct R stereochemistry and bent methylene linkers">
      <!-- Indanone (clickable) -->
      <g class="chem-moiety-hit" data-svg-moiety="indanone" role="button" tabindex="0" aria-label="Highlight indanone">
        <polygon points="34,40 52,30 70,40 70,60 52,70 34,60" fill="none" stroke="var(--primary)" stroke-width="2" />
        <circle cx="52" cy="50" r="10" fill="none" stroke="var(--primary)" stroke-width="1" stroke-dasharray="3 2" />
        <line x1="34" y1="40" x2="18" y2="31" stroke="var(--primary)" stroke-width="1.6" />
        <text x="2" y="33" font-size="8.5" font-family="var(--font-mono)" fill="var(--accent-warm)">MeO</text>
        <line x1="34" y1="60" x2="18" y2="69" stroke="var(--primary)" stroke-width="1.6" />
        <text x="2" y="75" font-size="8.5" font-family="var(--font-mono)" fill="var(--accent-warm)">MeO</text>
        <polygon points="70,40 92,34 104,50 92,66 70,60" fill="none" stroke="var(--primary)" stroke-width="2" />
        <line x1="90" y1="34" x2="94" y2="18" stroke="var(--accent-warm)" stroke-width="1.8" />
        <line x1="94" y1="35" x2="98" y2="19" stroke="var(--accent-warm)" stroke-width="1.8" />
        <text x="94" y="15" font-size="9.5" font-family="var(--font-mono)" fill="var(--accent-warm)">O</text>
        <!-- Hashed wedge from C8 (104,50) to bent CH2 C10 (123,39) => (R) configuration -->
        <line x1="107" y1="47.2" x2="108" y2="48.8" stroke="var(--primary)" stroke-width="1.6" />
        <line x1="110.2" y1="44.8" x2="112" y2="47.4" stroke="var(--primary)" stroke-width="1.6" />
        <line x1="113.5" y1="42.2" x2="116" y2="46" stroke="var(--primary)" stroke-width="1.6" />
        <line x1="116.8" y1="39.5" x2="120.2" y2="44.6" stroke="var(--primary)" stroke-width="1.6" />
        <line x1="120.1" y1="36.8" x2="124.2" y2="43.1" stroke="var(--primary)" stroke-width="1.6" />
        <text x="91" y="81" font-size="8.5" font-family="var(--font-mono)" fill="var(--text-muted)">C8 (R)</text>
        <text x="32" y="98" font-size="9" font-family="var(--font-mono)" fill="var(--primary)">Indanone</text>
      </g>
      <!-- Piperidine N14+ (clickable) — bent C8-C10-C11 (-CH2-) vertex at (123,39) -->
      <g class="chem-moiety-hit" data-svg-moiety="piperidine" role="button" tabindex="0" aria-label="Highlight piperidine">
        <line x1="123" y1="39" x2="143" y2="50" stroke="var(--accent-ochre)" stroke-width="2" />
        <polygon points="143,50 159,33 181,33 197,50 181,67 159,67" fill="none" stroke="var(--accent-ochre)" stroke-width="2" />
        <rect x="189" y="42" width="24" height="16" rx="3" fill="var(--surface-card)" />
        <text x="191" y="53" font-size="9.5" font-weight="700" font-family="var(--font-mono)" fill="var(--accent-water)">NH⁺</text>
        <text x="145" y="98" font-size="9" font-family="var(--font-mono)" fill="var(--accent-ochre)">Piperidine</text>
      </g>
      <!-- Benzyl (clickable) — methylene vertex at (233,63), attached to the ring vertex (254,60) -->
      <g class="chem-moiety-hit" data-svg-moiety="benzyl" role="button" tabindex="0" aria-label="Highlight benzyl">
        <line x1="213" y1="50" x2="233" y2="63" stroke="var(--accent-warm)" stroke-width="2" />
        <line x1="233" y1="63" x2="254" y2="60" stroke="var(--accent-warm)" stroke-width="2" />
        <polygon points="254,40 272,30 290,40 290,60 272,70 254,60" fill="none" stroke="var(--accent-warm)" stroke-width="2" />
        <circle cx="272" cy="50" r="10" fill="none" stroke="var(--accent-warm)" stroke-width="1" stroke-dasharray="3 2" />
        <text x="255" y="98" font-size="9" font-family="var(--font-mono)" fill="var(--accent-warm)">Benzyl</text>
      </g>
    </svg>
  `;
}

async function boot(): Promise<void> {
  const initTheme = readThemeState();
  applyThemeState(initTheme.family, initTheme.override, false);

  const app = document.getElementById('app')!;
  app.innerHTML = `
    <div class="loading-splash">
      <div class="wordmark-tiles">
        <span class="wordmark-tile">A</span><span class="wordmark-tile">C</span><span class="wordmark-tile">H</span><span class="wordmark-tile">E</span>
      </div>
      <div class="brand-sub">Loading 4EY7 Structure &amp; Science Telemetry…</div>
    </div>
  `;

  const [structureRes, telemetryRes, literatureRes] = await Promise.all([
    fetch('./data/ache_4ey7.json'),
    fetch('./data/science_telemetry.json'),
    fetch('./data/literature.json'),
  ]);

  if (!structureRes.ok || !telemetryRes.ok || !literatureRes.ok) {
    app.innerHTML = `<div class="loading-splash"><h2>Failed to load static science bundles</h2><p>Ensure <code>public/data/*.json</code> are built and served.</p></div>`;
    return;
  }

  const structure: AcheStructureData = await structureRes.json();
  const telemetry: ScienceTelemetryData = await telemetryRes.json();
  const literature: LiteraturePaper[] = await literatureRes.json();
  const validPmids = new Set(literature.map((p) => p.pmid));

  const savedVoiceId = (safeReadStorage('ache-neural-voice-id') as NeuralVoiceId | null) ?? 'F2';
  const validVoiceId: NeuralVoiceId = NEURAL_VOICES.some((v) => v.id === savedVoiceId) ? savedVoiceId : 'F2';
  const savedVoiceEnabled = safeReadStorage('ache-voice-enabled') !== 'false';

  const state: AppState = {
    themeFamily: initTheme.family,
    colorMode: initTheme.mode,
    docentMode: 'explore',
    activeRegionId: structure.regions[0].id,
    selection: null,
    hasCustomHighlight: false,
    layers: {
      showLigand: true,
      showWaters: true,
      showInteractions: true,
      showGorgeSurface: true,
      showLabels: true,
      showBackbone: true,
      showDimer: false,
      showPtms: false,
      cpkColors: false,
    },
    autoRotate: false,
    dockTab: 'interactions',
    leftCollapsed: false,
    rightCollapsed: false,
    dockCollapsed: true,
    upgradeOpen: false, // Tucked away so casual visitors see zero download walls!
    mobileSheet: 'none',
    storyPlaying: false,
    highlightedPmids: new Set(),
    voiceEnabled: savedVoiceEnabled,
    neuralVoiceId: validVoiceId,
    neuralStatus: 'idle',
    neuralDevice: '',
    neuralPreferDevice: 'wasm', // Default WASM to prevent dual-WebGPU OOM with LFM3!
    neuralProgress: 0,
    neuralDetail: '',
    neuralError: '',
    isSpeaking: false,
    isListening: false,
    modelId: MODEL_PRESETS[0].id,
    modelStatus: 'idle',
    modelProgress: 0,
    modelDetail: '',
    adapterName: '',
    lowVram: false,
    modelError: '',
    lastStats: null,
    enableThinking: false,
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        mode: 'explore',
        content:
          "Welcome! You're looking at a real 3D model of a brain enzyme (**acetylcholinesterase**) and the Alzheimer's drug **donepezil** parked inside its 2 nm canyon. Press **Story** for a guided tour or ask a question below. Instant Guide uses the local paper bundle; optional local AI models can be loaded separately. *(Donepezil gives modest symptomatic relief; it doesn't cure or halt Alzheimer's.)*",
        retrievedSources: literature.slice(0, 2),
        stats: { modelLabel: 'Instant Guide', source: 'instant' },
      },
    ],
  };

  const currentTheme = (): ThemeKey => `${state.themeFamily}-${state.colorMode}`;

  let storyTimer: number | null = null;
  let activeVoiceStreamText = '';
  let suppressedToolRounds = new Set<number>();

  const voice = new VoiceController({
    neuralVoiceId: state.neuralVoiceId,
    enabled: state.voiceEnabled,
    onSpeakingChange: (speaking) => {
      state.isSpeaking = speaking;
      renderDocentHeader();
      renderVoiceBar();
      renderTopBar();
    },
    onListeningChange: (listening) => {
      state.isListening = listening;
      renderDocentHeader();
      renderTalkButton();
    },
    onNeuralStatusChange: (info) => {
      state.neuralStatus = info.status;
      if (info.device) state.neuralDevice = info.device.toUpperCase();
      if (info.progress !== undefined) state.neuralProgress = info.progress;
      if (info.detail !== undefined) state.neuralDetail = info.detail;
      if (info.error) state.neuralError = info.error;
      renderVoiceBar();
      renderUpgradeCard();
    },
  });

  app.innerHTML = `
    <div class="atlas-shell" id="atlas-shell" data-mobile-sheet="none" data-dock-open="false" data-left-collapsed="false" data-right-collapsed="false">
      <main class="scene-stage" id="scene-stage" aria-label="3D Acetylcholinesterase and Donepezil molecular viewer"></main>
      <div class="scene-labels" id="scene-labels"></div>
      <div class="scene-legend glass-panel" id="scene-legend" role="region" aria-label="3D color legend"></div>
      <div class="hover-tooltip" id="hover-tooltip" hidden></div>
      <div class="selection-popover glass-panel" id="selection-popover" role="region" aria-label="Selected structure details" hidden></div>

      <header class="top-bar glass-panel" id="top-bar"></header>
      <aside class="left-rail" id="left-rail" aria-label="Guided tour stops and layers"></aside>
      <div class="story-stepper glass-panel" id="story-stepper" role="region" aria-label="Story stepper and camera controls"></div>
      <section class="bottom-dock glass-panel collapsed" id="bottom-dock" aria-label="Scientific telemetry and sources"></section>
      <aside class="docent-drawer glass-panel" id="docent-drawer" aria-label="Docent chat and voice guide"></aside>
      <nav class="mobile-nav glass-panel" id="mobile-nav" aria-label="Mobile view switcher"></nav>
    </div>
  `;

  const shellEl = document.getElementById('atlas-shell')!;
  const stageEl = document.getElementById('scene-stage')!;
  const labelLayer = document.getElementById('scene-labels')!;
  const legendEl = document.getElementById('scene-legend')!;
  const tooltipEl = document.getElementById('hover-tooltip')!;
  const popoverEl = document.getElementById('selection-popover')!;
  const topBarEl = document.getElementById('top-bar')!;
  const leftRailEl = document.getElementById('left-rail')!;
  const stepperEl = document.getElementById('story-stepper')!;
  const bottomDockEl = document.getElementById('bottom-dock')!;
  const docentDrawerEl = document.getElementById('docent-drawer')!;
  const mobileNavEl = document.getElementById('mobile-nav')!;

  function syncShellLayoutAttrs(): void {
    shellEl.setAttribute('data-dock-open', String(!state.dockCollapsed));
    shellEl.setAttribute('data-left-collapsed', String(state.leftCollapsed));
    shellEl.setAttribute('data-right-collapsed', String(state.rightCollapsed));
  }

  function openCitation(pmid: string): void {
    if (!literature.some((paper) => paper.pmid === pmid)) return;
    state.highlightedPmids = new Set([pmid]);
    state.dockTab = 'literature';
    state.dockCollapsed = false;
    const isMobile = window.matchMedia('(max-width: 820px)').matches;
    if (isMobile) {
      state.mobileSheet = 'data';
      shellEl.setAttribute('data-mobile-sheet', 'data');
    }
    renderBottomDock();
    if (isMobile) renderMobileNav();
    window.setTimeout(() => {
      const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      document.getElementById(`lit-${pmid}`)?.scrollIntoView({ behavior, block: 'nearest' });
    }, 0);
  }

  const scene = new AcheScene(stageEl, labelLayer, structure, currentTheme(), {
    onSelect: (sel) => {
      state.selection = sel;
      renderSelectionPopover();
      if (!state.dockCollapsed && state.dockTab === 'interactions') renderBottomDock();
    },
    onHover: (sel, x, y) => {
      if (!sel || window.matchMedia('(max-width: 820px)').matches) {
        tooltipEl.hidden = true;
        return;
      }
      tooltipEl.hidden = false;
      tooltipEl.style.left = `${Math.min(x + 14, window.innerWidth - 260)}px`;
      tooltipEl.style.top = `${Math.max(12, y - 14)}px`;
      tooltipEl.innerHTML = `
        <div><span class="hover-tooltip-title">${escapeHtml(sel.title)}</span><span class="hover-tooltip-badge">${escapeHtml(sel.badge)}</span></div>
        <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">Click to inspect &amp; ask</div>
      `;
    },
  });

  function stopStory(): void {
    state.storyPlaying = false;
    if (storyTimer !== null) {
      window.clearTimeout(storyTimer);
      storyTimer = null;
    }
    voice.stopSpeaking();
    renderStepper();
  }

  function advanceStoryStop(idx: number): void {
    if (!state.storyPlaying) return;
    if (idx >= structure.regions.length) {
      state.storyPlaying = false;
      renderStepper();
      return;
    }
    const region = structure.regions[idx];
    goToRegion(region.id);
    const story = PLAIN_REGION_STORY[region.id];
    const line = state.docentMode === 'explore' && story ? story.narration : region.summary;
    const storySources = (story?.pmids ?? [])
      .map((pmid) => literature.find((paper) => paper.pmid === pmid))
      .filter((paper): paper is LiteraturePaper => Boolean(paper));
    const storyMessage: ChatMessage = {
      id: `story_${region.id}`,
      role: 'assistant',
      mode: state.docentMode,
      content: line,
      pmids: story?.pmids,
      sources: storySources,
      retrievedSources: [],
    };
    const existingStory = state.messages.find((message) => message.id === storyMessage.id);
    if (existingStory) Object.assign(existingStory, storyMessage);
    else state.messages.push(storyMessage);
    renderChatMessages();
    const onFinished = () => {
      if (!state.storyPlaying) return;
      storyTimer = window.setTimeout(() => advanceStoryStop(idx + 1), 650);
    };
    if (state.voiceEnabled && voice.isTtsSupported()) {
      voice.speakImmediate(line, onFinished);
    } else {
      storyTimer = window.setTimeout(onFinished, 4200);
    }
  }

  function toggleStory(): void {
    if (state.storyPlaying) {
      stopStory();
      return;
    }
    state.storyPlaying = true;
    const curIdx = Math.max(0, structure.regions.findIndex((r) => r.id === state.activeRegionId));
    renderStepper();
    advanceStoryStop(curIdx);
  }

  function goToRegion(regionId: string): void {
    state.activeRegionId = regionId;
    state.selection = null;
    state.hasCustomHighlight = false;
    scene.focusRegion(regionId);
    renderSelectionPopover();
    renderLeftRail();
    renderStepper();
    if (!state.dockCollapsed) renderBottomDock();
  }

  const lfm = new LfmClient(structure, telemetry, literature, {
    onStatus: (status, info) => {
      state.modelStatus = status;
      if (info?.progress !== undefined) state.modelProgress = info.progress;
      if (info?.detail !== undefined) state.modelDetail = info.detail;
      if (info?.adapterName) state.adapterName = info.adapterName;
      if (info?.lowVram !== undefined) state.lowVram = info.lowVram;
      if (info?.error) state.modelError = info.error;
      if (status === 'ready') {
        state.modelError = '';
        state.modelProgress = 100;
        // Automatically prefer WASM for TTS if user loads it alongside LFM3 WebGPU
        state.neuralPreferDevice = 'wasm';
      }
      renderTopBar();
      renderDocentHeader();
      renderUpgradeCard();
      renderTalkButton();
    },
    onRoundToolCall: (round) => {
      // Suppress premature TTS on intermediate tool-calling rounds and reset cursor cleanly
      suppressedToolRounds.add(round);
      activeVoiceStreamText = '';
      voice.resetStream();
    },
    onStream: (text, { round, inToolCall, inThinking, tokPerSec }) => {
      const last = state.messages[state.messages.length - 1];
      if (!last || !last.streaming) return;
      last.content = text;
      const tps = tokPerSec ? ` · ${tokPerSec.toFixed(1)} tok/s` : '';
      if (inToolCall) {
        state.modelDetail = `Calling 3D / PubMed tool…${tps}`;
      } else if (inThinking) {
        state.modelDetail = `Thinking…${tps}`;
      } else {
        state.modelDetail = `Streaming${tps}`;
        // Only stream TTS on non-tool-suppressed rounds when text has settled past potential tool tags
        if (state.voiceEnabled && !suppressedToolRounds.has(round) && text.length > activeVoiceStreamText.length && text.includes(' ')) {
          activeVoiceStreamText = text;
          voice.feedStreamingText(text);
        }
      }
      updateStreamingBubble();
    },
    onToolEvent: (ev) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) last.tools = [...(last.tools ?? []), ev];
      updateStreamingBubble();
    },
    onDone: ({ content, thinking, pmids, sources, retrievedSources, stats }) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) {
        last.streaming = false;
        last.content = content || 'No response text was returned. Try again, or use Instant Guide for a local-bundle answer.';
        last.thinking = thinking || undefined;
        last.pmids = pmids;
        last.sources = sources;
        last.retrievedSources = retrievedSources;
        last.stats = stats;
      }
      state.lastStats = stats;
      state.modelDetail = '';
      if (state.voiceEnabled && content) {
        // Flush any remaining unspoken final sentence cleanly
        voice.flushStreamingText(content);
      }
      suppressedToolRounds.clear();
      activeVoiceStreamText = '';
      if (pmids.length > 0) {
        pmids.forEach((id) => state.highlightedPmids.add(id));
        if (!state.dockCollapsed) renderBottomDock();
      }
      renderUpgradeCard();
      renderChatMessages();
    },
    onError: (err) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) {
        last.streaming = false;
        last.content = `Inference error: ${err}`;
      } else {
        state.messages.push({ id: `err_${Date.now()}`, role: 'assistant', content: `Inference error: ${err}` });
      }
      state.modelDetail = '';
      renderChatMessages();
    },
    onFocusRegion: (regionId) => {
      const ok = scene.focusRegion(regionId);
      if (ok) {
        state.activeRegionId = regionId;
        state.selection = null;
        state.hasCustomHighlight = false;
        renderSelectionPopover();
        renderLeftRail();
        renderStepper();
        if (!state.dockCollapsed) renderBottomDock();
      }
      return ok;
    },
    onHighlightResidues: (residues) => {
      state.hasCustomHighlight = true;
      scene.highlightResidues(residues);
      renderStepper();
    },
    onSetLayers: (partial) => {
      state.layers = { ...state.layers, ...partial };
      scene.setLayers(partial);
      renderLeftRail();
      renderLegend();
    },
    onLiteratureHit: (_papers) => {
      if (!state.dockCollapsed && state.dockTab === 'literature') {
        renderBottomDock();
      }
    },
  });

  function applyThemeFamily(family: ThemeFamily): void {
    state.themeFamily = family;
    const key = applyThemeState(family, readThemeState().override, true);
    scene.applyTheme(key);
    renderTopBar();
    renderLegend();
  }

  function handleColorModeToggle(): void {
    const next = toggleColorMode(state.themeFamily, state.colorMode);
    state.colorMode = next.mode;
    scene.applyTheme(next.key);
    renderTopBar();
    renderLegend();
  }

  subscribeThemeChanges((next) => {
    state.themeFamily = next.family;
    state.colorMode = next.mode;
    scene.applyTheme(next.key);
    renderTopBar();
    renderLegend();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.selection) {
      state.selection = null;
      renderSelectionPopover();
    }
  });

  function renderLegend(): void {
    if (state.layers.cpkColors) {
      legendEl.innerHTML = `
        <span class="legend-item"><span class="legend-dot" style="background:#5c6670;"></span>C</span>
        <span class="legend-item"><span class="legend-dot" style="background:#3050f8;"></span>N</span>
        <span class="legend-item"><span class="legend-dot" style="background:#d92b2b;"></span>O</span>
        <span class="legend-item"><span class="legend-dot" style="background:#d4af37;"></span>S</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--accent-water);"></span>Water</span>
      `;
      return;
    }
    const drugColor = state.themeFamily === 'verde' ? '#1b8f5a' : '#2b5f94';
    legendEl.innerHTML = state.docentMode === 'explore'
      ? `
        <span class="legend-item"><span class="legend-dot" style="background:${drugColor};"></span>Alzheimer's drug</span>
        <span class="legend-item"><span class="legend-dot" style="background:#a3b2a5;"></span>Brain enzyme</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--accent-water);"></span>Trapped water</span>
      `
      : `
        <span class="legend-item"><span class="legend-dot" style="background:${drugColor};"></span>(R)-Donepezil</span>
        <span class="legend-item"><span class="legend-dot" style="background:#a3b2a5;"></span>Chain A (4EY7)</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--accent-water);"></span>HOH931/953</span>
        <span class="legend-item"><span class="legend-dot" style="background:var(--accent-warm);"></span>π–π / Triad</span>
      `;
  }

  function renderTopBar(): void {
    withFocusPreserved(() => {
      const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
      const dotClass =
        state.modelStatus === 'ready' ? 'ready'
        : state.modelStatus === 'downloading' || state.modelStatus === 'generating' ? 'busy'
        : state.modelStatus === 'error' || state.modelStatus === 'unsupported' ? 'error' : '';

      const statusText =
        state.modelStatus === 'ready' ? `${preset.shortLabel} · Live`
        : state.modelStatus === 'downloading' ? `Loading ${state.modelProgress}%`
        : state.modelStatus === 'generating' ? `${preset.shortLabel} · Thinking`
        : state.isSpeaking ? 'Speaking'
        : 'Ready · Instant Guide';

      const subtitle = state.docentMode === 'explore'
        ? "How an Alzheimer's drug plugs a brain enzyme · 20 Å (2 nm — ~50,000× thinner than a hair)"
        : `PDB ${structure.metadata.pdbId} · ${structure.metadata.resolutionAngstrom.toFixed(2)} Å · Human AChE & (R)-Donepezil`;

      topBarEl.innerHTML = `
        <div class="top-bar-inner">
          <div class="brand-group">
            <div class="wordmark-tiles" aria-hidden="true">
              <span class="wordmark-tile">A</span><span class="wordmark-tile">C</span><span class="wordmark-tile">H</span><span class="wordmark-tile">E</span>
            </div>
            <div style="min-width:0;">
              <h1 class="brand-title"><span class="sr-only">AChE </span>${state.docentMode === 'explore' ? 'Enzyme Gorge Atlas' : 'Gorge Atlas'}</h1>
              <div class="brand-sub">${escapeHtml(subtitle)}</div>
            </div>
          </div>
          <div class="top-controls">
            <span class="pill-badge ${state.modelStatus === 'ready' ? 'live' : ''}">
              <span class="status-dot ${dotClass}"></span>
              <span>${escapeHtml(statusText)}</span>
            </span>
            <a class="icon-btn" href="./sources.html" aria-label="Sources and methods">
              <span class="material-symbols-outlined" aria-hidden="true">menu_book</span>
              <span class="hide-mobile">Sources &amp; Methods</span>
            </a>
            <button type="button" class="icon-btn" id="btn-theme-family" aria-label="Switch theme style">
              <span class="material-symbols-outlined" aria-hidden="true">palette</span>
              <span class="hide-mobile">${state.themeFamily === 'verde' ? 'Verde Glass' : 'Azulejo'}</span>
            </button>
            <button type="button" class="icon-btn" id="btn-color-mode" aria-label="${state.colorMode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}">
              <span class="material-symbols-outlined" aria-hidden="true">${state.colorMode === 'dark' ? 'light_mode' : 'dark_mode'}</span>
            </button>
          </div>
        </div>
        <div class="tile-strip"></div>
      `;

      document.getElementById('btn-theme-family')?.addEventListener('click', () => {
        applyThemeFamily(state.themeFamily === 'verde' ? 'azulejo' : 'verde');
      });
      document.getElementById('btn-color-mode')?.addEventListener('click', handleColorModeToggle);
    });
  }

  function renderSelectionPopover(): void {
    const sel = state.selection;
    if (!sel) {
      popoverEl.hidden = true;
      return;
    }
    popoverEl.hidden = false;
    popoverEl.innerHTML = `
      <div class="selection-popover-top">
        <div style="min-width:0;">
          <strong style="font-family:var(--font-display);font-size:14px;">${escapeHtml(sel.title)}</strong>
          <span class="depth-pill" style="margin-left:5px;">${escapeHtml(sel.badge)}</span>
        </div>
        <button type="button" class="panel-collapse-btn" id="btn-close-sel" aria-label="Close selection">
          <span class="material-symbols-outlined" aria-hidden="true">close</span>
        </button>
      </div>
      <div style="font-size:11.5px;color:var(--text-secondary);line-height:1.4;">${escapeHtml(sel.note)}</div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="icon-btn primary" id="btn-ask-sel" style="height:28px;font-size:11.5px;">
          <span class="material-symbols-outlined" aria-hidden="true" style="font-size:15px;">forum</span><span>Ask Docent</span>
        </button>
      </div>
    `;
    document.getElementById('btn-close-sel')?.addEventListener('click', () => {
      state.selection = null;
      renderSelectionPopover();
    });
    document.getElementById('btn-ask-sel')?.addEventListener('click', () => {
      const prompt = state.docentMode === 'explore'
        ? `Tell me about ${sel.title} in plain English!`
        : `Explain the structural role and interactions of ${sel.title}.`;
      state.selection = null;
      renderSelectionPopover();
      state.rightCollapsed = false;
      syncShellLayoutAttrs();
      docentDrawerEl.classList.remove('collapsed');
      if (window.matchMedia('(max-width: 820px)').matches) {
        state.mobileSheet = 'docent';
        shellEl.setAttribute('data-mobile-sheet', 'docent');
        renderMobileNav();
      }
      submitPrompt(prompt);
    });
  }

  function renderStepper(): void {
    const idx = Math.max(0, structure.regions.findIndex((r) => r.id === state.activeRegionId));
    const region = structure.regions[idx];
    const story = PLAIN_REGION_STORY[region.id];
    const title = state.docentMode === 'explore' && story ? story.friendlyTitle : region.title;
    const citationButtons = story?.pmids?.length
      ? `<span class="stepper-citations">${story.pmids.map((pmid, index) => `<button type="button" class="pmid-inline" data-story-pmid="${pmid}" aria-label="Open source PMID:${pmid}">${state.docentMode === 'explore' ? `Source ${index + 1}` : `PMID:${pmid}`}</button>`).join('')}</span>`
      : '';

    stepperEl.innerHTML = `
      <button type="button" class="stepper-btn" id="btn-step-prev" aria-label="Previous stop">
        <span class="material-symbols-outlined" aria-hidden="true">chevron_left</span>
      </button>
      <div class="stepper-info">
        <span class="stepper-step">Stop ${idx + 1}/${structure.regions.length} · ${escapeHtml(region.depthAngstrom)}</span>
        <span class="stepper-title">${escapeHtml(title)}</span>${citationButtons}
      </div>
      <button type="button" class="stepper-btn" id="btn-step-next" aria-label="Next stop">
        <span class="material-symbols-outlined" aria-hidden="true">chevron_right</span>
      </button>
      <button type="button" class="stepper-btn play ${state.storyPlaying ? 'playing' : ''}" id="btn-play-story">
        <span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">${state.storyPlaying ? 'stop' : 'play_arrow'}</span>
        <span>${state.storyPlaying ? 'Stop' : 'Story'}</span>
      </button>
      ${
        state.hasCustomHighlight
          ? `<button type="button" class="stepper-btn on" id="btn-clear-hl" aria-label="Clear highlight" title="Clear highlight">Clear</button>`
          : ''
      }
      <div class="stepper-divider stepper-camera-tools"></div>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-zoom-out" aria-label="Zoom out"><span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">remove</span></button>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-zoom-in" aria-label="Zoom in"><span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">add</span></button>
      <button type="button" class="stepper-btn stepper-camera-tools ${state.autoRotate ? 'on' : ''}" id="btn-autorotate" aria-label="Toggle auto-rotate" aria-pressed="${state.autoRotate}"><span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">360</span></button>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-cam-reset" aria-label="Reset camera"><span class="material-symbols-outlined" aria-hidden="true" style="font-size:16px;">center_focus_strong</span></button>
    `;

    document.getElementById('btn-step-prev')?.addEventListener('click', () => {
      stopStory();
      goToRegion(structure.regions[(idx - 1 + structure.regions.length) % structure.regions.length].id);
    });
    document.getElementById('btn-step-next')?.addEventListener('click', () => {
      stopStory();
      goToRegion(structure.regions[(idx + 1) % structure.regions.length].id);
    });
    document.getElementById('btn-play-story')?.addEventListener('click', toggleStory);
    stepperEl.querySelectorAll<HTMLButtonElement>('[data-story-pmid]').forEach((btn) => {
      btn.addEventListener('click', () => openCitation(btn.dataset.storyPmid!));
    });
    document.getElementById('btn-clear-hl')?.addEventListener('click', () => goToRegion(state.activeRegionId));
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => scene.zoomBy(0.76));
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => scene.zoomBy(1.3));
    document.getElementById('btn-autorotate')?.addEventListener('click', () => {
      state.autoRotate = !state.autoRotate;
      scene.setAutoRotate(state.autoRotate);
      renderStepper();
    });
    document.getElementById('btn-cam-reset')?.addEventListener('click', () => {
      stopStory();
      goToRegion('overview');
    });
  }

  function renderLeftRail(): void {
    withFocusPreserved(() => {
      leftRailEl.classList.toggle('collapsed', state.leftCollapsed);
      syncShellLayoutAttrs();
      const ex = state.docentMode === 'explore';

      leftRailEl.innerHTML = `
        <div class="rail-card glass-panel">
          <div class="panel-header">
            <span class="panel-title">${ex ? 'Canyon Stops' : 'Gorge Descent · 20 Å'}</span>
            <button type="button" class="panel-collapse-btn" id="btn-toggle-left" aria-label="Toggle stops panel" aria-expanded="${!state.leftCollapsed}">
              <span class="material-symbols-outlined" aria-hidden="true">${state.leftCollapsed ? 'chevron_right' : 'chevron_left'}</span>
            </button>
          </div>
          <div class="rail-body">
            <div class="chapter-list">
              ${structure.regions
                .map((r) => {
                  const story = PLAIN_REGION_STORY[r.id];
                  const title = ex && story ? story.friendlyTitle : r.title;
                  const sub = ex && story ? story.friendlyTagline : r.subtitle;
                  return `
                    <button type="button" class="chapter-btn ${state.activeRegionId === r.id ? 'active' : ''}" data-region="${r.id}" aria-pressed="${state.activeRegionId === r.id}">
                      <div>
                        <div class="chapter-name">${escapeHtml(title)}</div>
                        <div class="chapter-sub">${escapeHtml(sub)}</div>
                      </div>
                      <span class="depth-pill">${escapeHtml(r.depthAngstrom)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div>
              <div class="panel-title" style="margin-bottom:6px;">${ex ? 'Show / Hide' : 'Scene Layers'}</div>
              <div class="layer-grid">
                <button type="button" class="layer-toggle ${state.layers.showLigand ? 'on' : ''}" data-layer="showLigand" aria-pressed="${state.layers.showLigand}">${ex ? 'Drug' : 'Donepezil'}</button>
                <button type="button" class="layer-toggle ${state.layers.showWaters ? 'on' : ''}" data-layer="showWaters" aria-pressed="${state.layers.showWaters}">${ex ? 'Water' : 'Waters'}</button>
                <button type="button" class="layer-toggle ${state.layers.showInteractions ? 'on' : ''}" data-layer="showInteractions" aria-pressed="${state.layers.showInteractions}">${ex ? 'Bonds' : 'Contacts'}</button>
                <button type="button" class="layer-toggle ${state.layers.showGorgeSurface ? 'on' : ''}" data-layer="showGorgeSurface" aria-pressed="${state.layers.showGorgeSurface}">${ex ? 'Guide' : 'Gorge Guide'}</button>
                <button type="button" class="layer-toggle ${state.layers.showBackbone ? 'on' : ''}" data-layer="showBackbone" aria-pressed="${state.layers.showBackbone}">${ex ? 'Enzyme' : 'Ribbon'}</button>
                <button type="button" class="layer-toggle ${state.layers.showLabels ? 'on' : ''}" data-layer="showLabels" aria-pressed="${state.layers.showLabels}">Labels</button>
                <button type="button" class="layer-toggle ${state.layers.showDimer ? 'on' : ''}" data-layer="showDimer" aria-pressed="${state.layers.showDimer}">Dimer</button>
                <button type="button" class="layer-toggle ${state.layers.showPtms ? 'on' : ''}" data-layer="showPtms" aria-pressed="${state.layers.showPtms}">${ex ? 'Sugars' : 'PTMs'}</button>
                <button type="button" class="layer-toggle ${state.layers.cpkColors ? 'on' : ''}" data-layer="cpkColors" aria-pressed="${state.layers.cpkColors}">CPK</button>
              </div>
              <button type="button" class="icon-btn" id="btn-reset-view" style="width:100%;margin-top:8px;">
                <span class="material-symbols-outlined" aria-hidden="true">restart_alt</span><span>Reset View</span>
              </button>
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 820px)').matches) {
          shellEl.setAttribute('data-mobile-sheet', 'none');
          state.mobileSheet = 'none';
          renderMobileNav();
          return;
        }
        state.leftCollapsed = !state.leftCollapsed;
        renderLeftRail();
      });

      leftRailEl.querySelectorAll<HTMLButtonElement>('[data-region]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopStory();
          goToRegion(btn.dataset.region!);
          if (window.matchMedia('(max-width: 820px)').matches) {
            state.mobileSheet = 'none';
            shellEl.setAttribute('data-mobile-sheet', 'none');
            renderMobileNav();
          }
        });
      });

      leftRailEl.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.layer as keyof SceneLayersState;
          state.layers = { ...state.layers, [key]: !state.layers[key] };
          scene.setLayers({ [key]: state.layers[key] });
          renderLeftRail();
          renderLegend();
        });
      });

      document.getElementById('btn-reset-view')?.addEventListener('click', () => {
        stopStory();
        goToRegion('overview');
      });
    });
  }

  function renderDockBody(): string {
    const activeRegion = structure.regions.find((r) => r.id === state.activeRegionId) ?? structure.regions[0];
    const ex = state.docentMode === 'explore';

    if (state.dockTab === 'interactions') {
      const selBanner = state.selection
        ? `<div class="kpi-card" style="margin-bottom:8px;border-color:var(--border-strong);">
            <div class="kpi-label">${escapeHtml(state.selection.badge)}</div>
            <div style="font-family:var(--font-display);font-size:14.5px;font-weight:600;">${escapeHtml(state.selection.title)}</div>
            <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(state.selection.note)}</div>
          </div>`
        : `<div style="margin-bottom:6px;">
            <strong style="font-family:var(--font-display);font-size:14px;">${escapeHtml(activeRegion.title)}</strong>
            <span class="depth-pill" style="margin-left:6px;">${escapeHtml(activeRegion.depthAngstrom)}</span>
            <p style="margin:3px 0 0;color:var(--text-secondary);font-size:11.5px;">${escapeHtml(activeRegion.summary)}</p>
          </div>`;

      const filteredIx = structure.interactions.filter((ix) =>
        activeRegion.id === 'overview' ? true : activeRegion.interactionTypes.includes(ix.type),
      );
      const list = filteredIx.length > 0 ? filteredIx : structure.interactions;

      return `
        ${ex ? `<div class="plain-banner">How the drug sticks inside the enzyme tunnel — measured directly from the 4EY7 crystal structure (1 Å = 0.1 nm).</div>` : ''}
        ${selBanner}
        <div class="interaction-list">
          ${list
            .map(
              (ix) => `
            <div class="ix-row">
              <div class="ix-top">
                <span>${escapeHtml(ix.from)} ↔ ${escapeHtml(ix.to)}</span>
                <span class="ix-dist">${ix.planeDistance ? `${ix.planeDistance.toFixed(2)} Å∥ (${ix.tiltDeg?.toFixed(0)}°)` : `${ix.distance.toFixed(2)} Å`}</span>
              </div>
              <div class="ix-type">${escapeHtml(ix.type.replace(/_/g, ' '))}</div>
              <div style="font-size:10.5px;color:var(--text-secondary);">${escapeHtml(ix.note)}</div>
            </div>
          `,
            )
            .join('')}
        </div>
      `;
    }

    if (state.dockTab === 'chemistry') {
      const d = telemetry.drug;
      const b = telemetry.bioactivity;
      return `
        ${ex ? `<div class="plain-banner"><strong>About the drug:</strong> ${escapeHtml(d.symptomaticDisclaimer)}</div>` : ''}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Formula · MW · Ro5</div>
            <div class="kpi-value">${d.molecularWeight.toFixed(1)} Da</div>
            <div class="kpi-sub">${escapeHtml(d.formula)} · ${d.lipinskiRo5Pass ? 'Ro5 Pass' : 'Ro5 Fail'}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Human AChE IC50</div>
            <div class="kpi-value">${b.humanAcheMedianIc50Nm ?? '—'} nM</div>
            <div class="kpi-sub">n=${b.sampleCountAche} · ${b.targetChemblId}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">BChE Selectivity</div>
            <div class="kpi-value">${b.selectivityFoldOverBche ? `${Math.round(b.selectivityFoldOverBche)}×` : '—'}</div>
            <div class="kpi-sub">BChE ${b.humanBcheMedianIc50Nm ?? '—'} nM (n=${b.sampleCountBche})</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">pKa (assumed) · LogD₇.₄ · t½</div>
            <div class="kpi-value">${d.pKa}</div>
            <div class="kpi-sub">${escapeHtml(d.logD74Approx ? `LogD₇.₄ ~${d.logD74Approx}` : `XLogP ${d.xLogP}`)} · ~${d.halfLifeHours}h</div>
          </div>
        </div>
        <div class="chem-2d-wrap">
          ${renderDonepezilSvg()}
          <div style="flex:1;min-width:190px;font-size:11px;color:var(--text-secondary);line-height:1.4;">
            <strong>${escapeHtml(d.enantiomer)}</strong> (clinical: ${escapeHtml(d.clinicalForm)}).<br/>
            ${escapeHtml(d.protonationAtPh74)}.<br/>
            <strong>pKa caveat:</strong> ${escapeHtml(d.pKaSourceNote ?? '')}<br/>
            <strong>BBB &amp; safety:</strong> ${escapeHtml(d.bbbNote)} ${escapeHtml(d.peripheralSideEffects)}
          </div>
        </div>
        <div class="moiety-row">
          ${structure.ligand.moieties
            .map((m) => `<button type="button" class="moiety-btn" data-moiety="${m.id}"><strong>${escapeHtml(m.name)}</strong><span>${escapeHtml(m.targetSite)}</span></button>`)
            .join('')}
        </div>
        <div class="comp-table-wrap" tabindex="0" role="region" aria-labelledby="comp-table-caption">
          <table class="comp-table">
            <caption id="comp-table-caption" class="sr-only">Human ChEMBL comparator drugs</caption>
            <thead><tr><th scope="col">Drug</th><th scope="col">Human AChE IC50 (n)</th><th scope="col">Human BChE IC50 (n)</th><th scope="col">Selectivity</th><th scope="col">Mechanism</th></tr></thead>
            <tbody>
              <tr><th scope="row">Donepezil</th><td>${b.humanAcheMedianIc50Nm ?? '—'} nM (n=${b.sampleCountAche})</td><td>${b.humanBcheMedianIc50Nm ?? '—'} nM (n=${b.sampleCountBche})</td><td>${b.selectivityFoldOverBche ? `${Math.round(b.selectivityFoldOverBche)}× AChE` : '—'}</td><td>Reversible dual-site</td></tr>
              ${d.comparators
                .map((c) => {
                  const selLabel =
                    c.humanAcheMedianIc50Nm && c.humanBcheMedianIc50Nm
                      ? c.humanBcheMedianIc50Nm >= c.humanAcheMedianIc50Nm
                        ? `${Math.round(c.humanBcheMedianIc50Nm / c.humanAcheMedianIc50Nm)}× AChE`
                        : `${Math.round(c.humanAcheMedianIc50Nm / c.humanBcheMedianIc50Nm)}× BChE`
                      : '—';
                  const covMark = c.isCovalentTimeDependent ? ' *' : '';
                  return `<tr><th scope="row">${escapeHtml(c.name)}${covMark}</th><td>${c.humanAcheMedianIc50Nm ?? '—'} nM (n=${c.humanAcheSampleCount})</td><td>${c.humanBcheMedianIc50Nm ?? '—'} nM (n=${c.humanBcheSampleCount})</td><td>${selLabel}</td><td>${escapeHtml(c.mechanismClass)}</td></tr>`;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        ${b.covalentCaveat ? `<p style="font-size:10px;color:var(--accent-warm);margin:5px 0 0;">* ${escapeHtml(b.covalentCaveat)}</p>` : ''}
        <p style="font-size:10.5px;color:var(--text-secondary);margin:6px 0 0;"><strong>Selectivity basis:</strong> ${escapeHtml(b.bcheSelectivityBasis)} <strong>Toxin / drug classes:</strong> ${d.inhibitorClasses.map((ic) => `${escapeHtml(ic.name)} (${escapeHtml(ic.example)})`).join(' · ')}.</p>
        <div class="attribution-bar">
          ${telemetry.attributions.map((a) => `<a href="${escapeHtml(safeHttpUrl(a.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.name)}</a>`).join(' · ')}
        </div>
      `;
    }

    if (state.dockTab === 'genomics') {
      const g = telemetry.genomics;
      const maxTpm = Math.max(...g.topTissues.map((t) => t.medianTpm), 1);
      return `
        ${ex ? `<div class="plain-banner"><strong>Where is this enzyme made in the human body?</strong> Brain cholinergic synapses and skeletal-muscle junctions rely on it to clear acetylcholine after each signal.</div>` : ''}
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Gene · Ensembl</div>
            <div class="kpi-value">${escapeHtml(g.symbol)}</div>
            <div class="kpi-sub">${escapeHtml(g.ensemblGeneId)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Locus (${escapeHtml(g.assembly)})</div>
            <div class="kpi-value" style="font-size:13px;">${escapeHtml(g.locus)}</div>
            <div class="kpi-sub">Strand ${g.strand > 0 ? '+' : '−'} · ${g.exonCount} exons (canonical AChE-T)</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Ensembl canonical transcript</div>
            <div class="kpi-value" style="font-size:13px;">${escapeHtml(g.canonicalTranscript)}</div>
            <div class="kpi-sub">UniProt ${escapeHtml(g.uniprotId)} · ${g.proteinLengthAa} aa</div>
          </div>
        </div>
        <p style="font-size:10.5px;color:var(--text-secondary);margin:0 0 6px;"><strong>Numbering note:</strong> ${escapeHtml(g.numberingNote)}${g.exonCountNote ? ` ${escapeHtml(g.exonCountNote)}` : ''}${g.transcriptNote ? ` ${escapeHtml(g.transcriptNote)}` : ''}</p>
        <div class="panel-title">GTEx ${escapeHtml(g.gtexDataset)} Top Baseline Tissue Expression (Median TPM)</div>
        <div class="tpm-bars">
          ${g.topTissues
            .map((t) => `<div class="tpm-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.name)}${t.note ? ` <small style="color:var(--text-muted);">(${escapeHtml(t.note)})</small>` : ''}</span><div class="tpm-track"><div class="tpm-fill" style="width:${((t.medianTpm / maxTpm) * 100).toFixed(1)}%"></div></div><span class="tpm-val">${t.medianTpm.toFixed(1)} TPM</span></div>`)
            .join('')}
        </div>
        ${g.gtexCaveat ? `<p style="font-size:10px;color:var(--text-muted);margin:6px 0 0;line-height:1.4;"><strong>Bulk RNA caveat:</strong> ${escapeHtml(g.gtexCaveat)}</p>` : ''}
        <div class="interaction-list" style="margin-top:8px;">
          ${g.isoforms
            .map((iso) => `<div class="ix-row"><div class="ix-top"><span>${escapeHtml(iso.name)}</span></div><div class="ix-type">${escapeHtml(iso.location)}</div><div style="font-size:10.5px;color:var(--text-secondary);">${escapeHtml(iso.role)}</div></div>`)
            .join('')}
        </div>
      `;
    }

    return `
      <div class="lit-grid">
        ${literature
          .map(
            (p) => `
          <div class="lit-card ${state.highlightedPmids.has(p.pmid) ? 'highlighted' : ''}" id="lit-${p.pmid}">
            <div class="lit-title">${escapeHtml(p.title)}</div>
            <div class="lit-meta">${escapeHtml(p.authors)} · ${escapeHtml(p.journal)} (${escapeHtml(p.year)}) · PMID:${p.pmid}${p.species ? ` · <em>${escapeHtml(p.species)}</em>` : ''}${p.studyType ? ` · ${escapeHtml(p.studyType)}` : ''}</div>
            <div class="lit-takeaway">${escapeHtml(p.keyTakeaway)}</div>
            <div class="lit-actions">
              <button type="button" class="icon-btn" style="height:24px;font-size:10.5px;padding:0 7px;" data-focus-paper="${p.pmid}">Highlight 3D</button>
              <a class="lit-link" href="${escapeHtml(safeHttpUrl(p.url))}" target="_blank" rel="noopener noreferrer">PubMed ↗</a>
              ${p.doi ? `<a class="lit-link" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : ''}
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
      <div class="attribution-bar">
        Citations retrieved via PubMed / NCBI E-utilities — review paper licenses and NCBI policies before redistribution.
        <a class="lit-link" href="./sources.html" style="margin-left:6px;">Read full Sources &amp; Methods →</a>
      </div>
    `;
  }

  function renderBottomDock(): void {
    withFocusPreserved(() => {
      bottomDockEl.classList.toggle('collapsed', state.dockCollapsed);
      syncShellLayoutAttrs();

      bottomDockEl.innerHTML = `
        <div class="dock-tabs-bar">
          <div class="dock-tabs" role="tablist" aria-label="Scientific data tabs">
            <button type="button" role="tab" id="dock-tab-interactions" aria-controls="dock-panel" tabindex="${state.dockTab === 'interactions' ? '0' : '-1'}" aria-selected="${state.dockTab === 'interactions' && !state.dockCollapsed}" class="tab-btn ${state.dockTab === 'interactions' && !state.dockCollapsed ? 'active' : ''}" data-tab="interactions">
              <span class="material-symbols-outlined" aria-hidden="true">hub</span>Interactions
            </button>
            <button type="button" role="tab" id="dock-tab-chemistry" aria-controls="dock-panel" tabindex="${state.dockTab === 'chemistry' ? '0' : '-1'}" aria-selected="${state.dockTab === 'chemistry' && !state.dockCollapsed}" class="tab-btn ${state.dockTab === 'chemistry' && !state.dockCollapsed ? 'active' : ''}" data-tab="chemistry">
              <span class="material-symbols-outlined" aria-hidden="true">science</span>Chemistry
            </button>
            <button type="button" role="tab" id="dock-tab-genomics" aria-controls="dock-panel" tabindex="${state.dockTab === 'genomics' ? '0' : '-1'}" aria-selected="${state.dockTab === 'genomics' && !state.dockCollapsed}" class="tab-btn ${state.dockTab === 'genomics' && !state.dockCollapsed ? 'active' : ''}" data-tab="genomics">
              <span class="material-symbols-outlined" aria-hidden="true">genetics</span>Genomics
            </button>
            <button type="button" role="tab" id="dock-tab-literature" aria-controls="dock-panel" tabindex="${state.dockTab === 'literature' ? '0' : '-1'}" aria-selected="${state.dockTab === 'literature' && !state.dockCollapsed}" class="tab-btn ${state.dockTab === 'literature' && !state.dockCollapsed ? 'active' : ''}" data-tab="literature">
              <span class="material-symbols-outlined" aria-hidden="true">menu_book</span>Sources (${literature.length})
            </button>
          </div>
          <button type="button" class="panel-collapse-btn" id="btn-toggle-dock" aria-label="Toggle data dock" aria-expanded="${!state.dockCollapsed}">
            <span class="material-symbols-outlined" aria-hidden="true">${state.dockCollapsed ? 'expand_less' : 'expand_more'}</span>
          </button>
        </div>
        <div class="dock-content" id="dock-panel" role="tabpanel" aria-labelledby="dock-tab-${state.dockTab}">${renderDockBody()}</div>
      `;

      document.getElementById('btn-toggle-dock')?.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 820px)').matches) {
          state.mobileSheet = 'none';
          shellEl.setAttribute('data-mobile-sheet', 'none');
          renderMobileNav();
          return;
        }
        state.dockCollapsed = !state.dockCollapsed;
        renderBottomDock();
      });

      const dockTabs = Array.from(bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-tab]'));
      dockTabs.forEach((btn, index) => {
        btn.addEventListener('click', () => {
          const nextTab = btn.dataset.tab as DockTab;
          if (!state.dockCollapsed && state.dockTab === nextTab && !window.matchMedia('(max-width: 820px)').matches) {
            state.dockCollapsed = true;
          } else {
            state.dockTab = nextTab;
            state.dockCollapsed = false;
          }
          renderBottomDock();
        });
        btn.addEventListener('keydown', (event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const nextIndex = event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? dockTabs.length - 1
              : (index + (event.key === 'ArrowRight' ? 1 : -1) + dockTabs.length) % dockTabs.length;
          dockTabs[nextIndex].focus();
          dockTabs[nextIndex].click();
        });
      });

      const handleMoietyClick = (m: 'indanone' | 'piperidine' | 'benzyl') => {
        scene.highlightMoiety(m);
        state.activeRegionId = m === 'indanone' ? 'pas_entrance' : m === 'piperidine' ? 'aromatic_gorge' : 'cas_choline_site';
        renderLeftRail();
        renderStepper();
      };
      bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-moiety]').forEach((btn) => {
        btn.addEventListener('click', () => handleMoietyClick(btn.dataset.moiety as 'indanone' | 'piperidine' | 'benzyl'));
      });
      bottomDockEl.querySelectorAll<SVGGElement>('[data-svg-moiety]').forEach((g) => {
        const activate = () => handleMoietyClick(g.dataset.svgMoiety as 'indanone' | 'piperidine' | 'benzyl');
        g.addEventListener('click', activate);
        g.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          activate();
        });
      });

      bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-focus-paper]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const paper = literature.find((p) => p.pmid === btn.dataset.focusPaper);
          if (!paper) return;
          state.hasCustomHighlight = true;
          scene.highlightResidues(paper.linkedResidues);
          state.highlightedPmids = new Set([paper.pmid]);
          renderStepper();
          renderBottomDock();
        });
      });
    });
  }

  function renderDocentShell(): void {
    docentDrawerEl.classList.toggle('collapsed', state.rightCollapsed);
    syncShellLayoutAttrs();

    docentDrawerEl.innerHTML = `
      <div class="docent-header" id="docent-header"></div>
      <div class="docent-body">
        <div class="mode-switch" id="mode-switch" role="group" aria-label="Explanation style"></div>
        <div id="upgrade-slot"></div>
        <div class="voice-bar" id="voice-bar"></div>
        <div class="starter-chips" id="starter-chips"></div>
        <div class="chat-scroll" id="chat-scroll" role="log" aria-live="polite" aria-label="Conversation transcript"></div>
        <form class="chat-form" id="chat-form">
          <div class="chat-input-row">
            <button type="button" class="icon-btn" id="btn-talk" aria-label="Voice input"><span class="material-symbols-outlined" aria-hidden="true">mic</span></button>
            <label for="chat-input" class="sr-only">Ask a question about acetylcholinesterase or donepezil</label>
            <input type="text" class="chat-input" id="chat-input" placeholder="Ask anything about this enzyme…" autocomplete="off" />
            <button type="submit" class="icon-btn primary" id="chat-send-btn" aria-label="Send message"><span class="material-symbols-outlined" aria-hidden="true">arrow_upward</span></button>
          </div>
          <div class="chat-meta-row">
            <label><input type="checkbox" id="chk-thinking" ${state.enableThinking ? 'checked' : ''} />Reasoning trace</label>
            <span id="chat-status-hint" aria-live="polite">100% local · Zero backend</span>
          </div>
        </form>
      </div>
    `;

    document.getElementById('chk-thinking')?.addEventListener('change', (e) => {
      state.enableThinking = (e.target as HTMLInputElement).checked;
    });

    document.getElementById('chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (state.modelStatus === 'generating') {
        lfm.stop();
        voice.stopSpeaking();
        return;
      }
      const input = document.getElementById('chat-input') as HTMLInputElement;
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      submitPrompt(text);
    });

    renderDocentHeader();
    renderModeSwitch();
    renderUpgradeCard();
    renderVoiceBar();
    renderStarterChips();
    renderTalkButton();
    renderChatMessages();
  }

  function renderModeSwitch(): void {
    const el = document.getElementById('mode-switch');
    if (!el) return;
    el.innerHTML = `
      <button type="button" aria-pressed="${state.docentMode === 'explore'}" class="mode-btn ${state.docentMode === 'explore' ? 'active' : ''}" data-mode="explore">
        <span class="material-symbols-outlined" aria-hidden="true" style="font-size:15px;">auto_stories</span>Explore
      </button>
      <button type="button" aria-pressed="${state.docentMode === 'lab'}" class="mode-btn ${state.docentMode === 'lab' ? 'active' : ''}" data-mode="lab">
        <span class="material-symbols-outlined" aria-hidden="true" style="font-size:15px;">biotech</span>Lab Controls
      </button>
    `;
    el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.docentMode = btn.dataset.mode as DocentMode;
        renderTopBar();
        renderLegend();
        renderModeSwitch();
        renderStarterChips();
        renderLeftRail();
        renderStepper();
        if (!state.dockCollapsed) renderBottomDock();
        renderChatMessages();
      });
    });
  }

  function renderStarterChips(): void {
    const el = document.getElementById('starter-chips');
    if (!el) return;
    const prompts = state.docentMode === 'explore' ? EXPLORE_STARTER_PROMPTS : LAB_STARTER_PROMPTS;
    el.innerHTML = prompts.map((p) => `<button type="button" class="chip-btn" data-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('');
    el.querySelectorAll<HTMLButtonElement>('[data-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => submitPrompt(btn.dataset.prompt!));
    });
  }

  function renderUpgradeCard(): void {
    const slot = document.getElementById('upgrade-slot');
    if (!slot) return;
    const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
    const sendBtn = document.getElementById('chat-send-btn');
    if (sendBtn) sendBtn.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${state.modelStatus === 'generating' ? 'stop' : 'arrow_upward'}</span>`;

    const llmBadge =
      state.modelStatus === 'ready' || state.modelStatus === 'generating'
        ? `⚡ ${preset.shortLabel} Live`
        : state.modelStatus === 'downloading'
          ? `AI ${state.modelProgress}%`
          : 'Instant Guide';
    const voiceBadge =
      state.neuralStatus === 'ready'
        ? `Neural ${state.neuralDevice}`
        : state.neuralStatus === 'downloading'
          ? `Voice ${state.neuralProgress}%`
          : 'Browser Voice';

    const shouldStayOpen = state.upgradeOpen || state.modelStatus === 'downloading' || state.neuralStatus === 'downloading';

    slot.innerHTML = `
      <details class="upgrade-card ${state.modelStatus === 'ready' ? 'live' : ''}" id="upgrade-details" ${shouldStayOpen ? 'open' : ''}>
        <summary class="upgrade-summary">
          <span>${escapeHtml(llmBadge)} · ${escapeHtml(voiceBadge)}</span>
          <span style="color:var(--primary);">${shouldStayOpen ? 'Hide' : 'Upgrade Models ▾'}</span>
        </summary>
        <div class="upgrade-body">
          <!-- Local LLM -->
          <div>
            <div class="panel-title" style="margin-bottom:4px;">Local AI (Optional · WebGPU)</div>
            ${
              state.modelStatus === 'ready' || state.modelStatus === 'generating'
                ? `<div class="model-row">
                    <span class="status-dot ${state.modelStatus === 'generating' ? 'busy' : 'ready'}"></span>
                    <span style="font-size:11px;flex:1;"><strong>${escapeHtml(preset.shortLabel)}</strong>${state.lastStats?.tokPerSec ? ` · ${state.lastStats.tokPerSec} tok/s` : ''}</span>
                    <button type="button" class="voice-chip" id="btn-unload-model">Switch</button>
                  </div>`
                : state.modelStatus === 'downloading'
                  ? `<div class="progress-track" role="progressbar" aria-valuenow="${state.modelProgress}" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill" style="width:${state.modelProgress}%"></div></div>
                     <div class="progress-label"><span>${escapeHtml(state.modelDetail || 'Downloading…')}</span><button type="button" class="voice-chip stop" style="height:20px;font-size:9.5px;" id="btn-cancel-ai">Cancel</button></div>`
                  : `<div class="model-row">
                      <select class="model-select" id="model-select" aria-label="Choose local AI model">
                        ${MODEL_PRESETS.map((p) => `<option value="${p.id}" ${p.id === state.modelId ? 'selected' : ''}>${escapeHtml(p.shortLabel)} (${p.approxSize})</option>`).join('')}
                      </select>
                      <button type="button" class="icon-btn primary" id="btn-load-model" style="height:28px;" ${state.modelStatus === 'unsupported' ? 'disabled' : ''}>Load AI</button>
                    </div>
                    ${state.modelError ? `<p class="model-note" style="color:var(--accent-warm);margin-top:4px;">${escapeHtml(state.modelError)}</p>` : state.lowVram ? `<p class="model-note" style="color:var(--accent-ochre);margin-top:4px;">Low GPU buffer limit detected — try LFM2.5-350M.</p>` : ''}`
            }
          </div>

          <!-- Local Neural TTS -->
          <div style="border-top:1px dashed var(--border-subtle);padding-top:6px;">
            <div class="panel-title" style="margin-bottom:4px;">Studio Neural Voice (44.1 kHz · ~260 MB)</div>
            ${
              state.neuralStatus === 'ready'
                ? `<span class="provenance-badge lfm">● Supertonic-2 ready (${escapeHtml(state.neuralDevice || 'WASM')})</span>`
                : state.neuralStatus === 'downloading'
                  ? `<div class="progress-track" role="progressbar" aria-valuenow="${state.neuralProgress}" aria-valuemin="0" aria-valuemax="100"><div class="progress-fill" style="width:${state.neuralProgress}%"></div></div>
                     <div class="progress-label"><span>${escapeHtml(state.neuralDetail || 'Loading…')}</span><button type="button" class="voice-chip stop" style="height:20px;font-size:9.5px;" id="btn-cancel-tts">Cancel</button></div>`
                  : `<div class="model-row">
                      <select class="model-select" id="tts-device-select" aria-label="Voice compute device">
                        <option value="wasm" ${state.neuralPreferDevice === 'wasm' ? 'selected' : ''}>WASM (Safe with LFM3)</option>
                        <option value="webgpu" ${state.neuralPreferDevice === 'webgpu' ? 'selected' : ''}>WebGPU (Fastest solo)</option>
                      </select>
                      <button type="button" class="icon-btn" id="btn-load-neural" style="height:28px;">Load Voice</button>
                    </div>
                    ${state.neuralError ? `<p class="model-note" style="color:var(--accent-warm);margin-top:4px;">${escapeHtml(state.neuralError)}</p>` : ''}`
            }
          </div>
        </div>
      </details>
    `;

    document.getElementById('upgrade-details')?.addEventListener('toggle', (e) => {
      state.upgradeOpen = (e.target as HTMLDetailsElement).open;
    });
    document.getElementById('model-select')?.addEventListener('change', (e) => {
      state.modelId = (e.target as HTMLSelectElement).value;
      renderTopBar();
      renderDocentHeader();
      renderUpgradeCard();
    });
    document.getElementById('btn-load-model')?.addEventListener('click', () => {
      state.upgradeOpen = true;
      lfm.loadModel(state.modelId);
    });
    document.getElementById('btn-cancel-ai')?.addEventListener('click', () => lfm.cancelLoad());
    document.getElementById('btn-unload-model')?.addEventListener('click', () => lfm.unloadModel());
    document.getElementById('tts-device-select')?.addEventListener('change', (e) => {
      state.neuralPreferDevice = (e.target as HTMLSelectElement).value as 'wasm' | 'webgpu';
    });
    document.getElementById('btn-load-neural')?.addEventListener('click', () => {
      state.upgradeOpen = true;
      voice.loadNeuralVoice(state.neuralPreferDevice);
    });
    document.getElementById('btn-cancel-tts')?.addEventListener('click', () => voice.cancelNeuralLoad());
  }

  function renderVoiceBar(): void {
    const el = document.getElementById('voice-bar');
    if (!el) return;
    el.innerHTML = `
      <button type="button" class="voice-chip ${state.voiceEnabled ? 'on' : ''}" id="btn-voice-toggle">
        <span class="material-symbols-outlined" aria-hidden="true" style="font-size:14px;">${state.voiceEnabled ? 'volume_up' : 'volume_off'}</span>
        <span>${state.voiceEnabled ? 'Voice' : 'Muted'}</span>
      </button>
      <select class="model-select" id="voice-select" aria-label="Select voice" style="height:26px;padding:2px 6px;font-size:10px;min-width:128px;">
        ${NEURAL_VOICES.map((v) => `<option value="${v.id}" ${v.id === state.neuralVoiceId ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
      </select>
      <button type="button" class="voice-chip" id="btn-voice-preview">Preview</button>
      ${state.isSpeaking ? `<button type="button" class="voice-chip stop" id="btn-voice-stop">Stop</button>` : ''}
    `;

    document.getElementById('btn-voice-toggle')?.addEventListener('click', () => {
      state.voiceEnabled = !state.voiceEnabled;
      safeWriteStorage('ache-voice-enabled', String(state.voiceEnabled));
      voice.setEnabled(state.voiceEnabled);
      renderVoiceBar();
    });
    document.getElementById('voice-select')?.addEventListener('change', (e) => {
      const next = (e.target as HTMLSelectElement).value as NeuralVoiceId;
      state.neuralVoiceId = next;
      safeWriteStorage('ache-neural-voice-id', next);
      voice.setNeuralVoiceId(next);
    });
    document.getElementById('btn-voice-preview')?.addEventListener('click', () => voice.previewVoice());
    document.getElementById('btn-voice-stop')?.addEventListener('click', () => {
      stopStory();
      voice.stopSpeaking();
    });
  }

  function renderTalkButton(): void {
    const btn = document.getElementById('btn-talk') as HTMLButtonElement | null;
    if (!btn) return;
    const supported = voice.isSttSupported();
    btn.disabled = !supported;
    btn.title = supported ? (state.isListening ? 'Stop listening' : 'Press to talk') : 'Voice input unavailable in this browser';
    btn.setAttribute('aria-label', supported ? 'Voice input' : 'Voice input unavailable in this browser');
    btn.classList.toggle('danger', state.isListening);
    btn.setAttribute('aria-pressed', String(state.isListening));
    btn.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${state.isListening ? 'mic_off' : 'mic'}</span>`;
    btn.onclick = () => {
      if (!supported) return;
      if (state.isListening) {
        voice.stopListening();
        return;
      }
      const input = document.getElementById('chat-input') as HTMLInputElement;
      voice.startListening({
        onInterim: (t) => { input.value = t; },
        onFinal: (finalText) => { input.value = ''; submitPrompt(finalText); },
        onError: (err) => {
          const hint = document.getElementById('chat-status-hint');
          if (hint) hint.textContent = err;
        },
      });
    };
  }

  function renderDocentHeader(): void {
    const header = document.getElementById('docent-header');
    if (!header) return;
    const isBusy = state.modelStatus === 'downloading' || state.modelStatus === 'generating' || state.isListening;
    const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
    const orbClass = state.isSpeaking ? 'speaking' : isBusy ? 'active' : '';
    const subLabel = state.isSpeaking ? 'Speaking…'
      : state.isListening ? 'Listening…'
      : state.modelStatus === 'ready' ? `${preset.shortLabel} · Live WebGPU`
      : 'Instant Guide · Works right away';

    header.innerHTML = `
      <div class="docent-title-group">
        <div class="orb-wrap ${orbClass}"><div class="lfm-orb" aria-hidden="true"><div class="lfm-orb-eyes"><span></span><span></span></div></div></div>
        <div>
          <div class="docent-title">Liquid Docent</div>
          <div class="docent-subtitle">${escapeHtml(subLabel)}</div>
        </div>
      </div>
      <button type="button" class="panel-collapse-btn" id="btn-toggle-right" aria-label="Toggle docent drawer" aria-expanded="${!state.rightCollapsed}">
        <span class="material-symbols-outlined" aria-hidden="true">${state.rightCollapsed ? 'chevron_left' : 'chevron_right'}</span>
      </button>
    `;

    document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 820px)').matches) {
        state.mobileSheet = 'none';
        shellEl.setAttribute('data-mobile-sheet', 'none');
        renderMobileNav();
        return;
      }
      state.rightCollapsed = !state.rightCollapsed;
      docentDrawerEl.classList.toggle('collapsed', state.rightCollapsed);
      syncShellLayoutAttrs();
      renderDocentHeader();
    });
  }

  function renderSourcesDetails(citedSources: LiteraturePaper[] | undefined, retrievedSources: LiteraturePaper[] | undefined): string {
    const cited = citedSources ?? [];
    const retrieved = retrievedSources ?? [];
    if (cited.length === 0 && retrieved.length === 0) return '';
    const summaryLabel =
      cited.length > 0 && retrieved.length > 0
        ? `Sources &amp; Citations (${cited.length}) · Additional Retrieved (${retrieved.length})`
        : cited.length > 0
          ? `Sources &amp; Citations (${cited.length})`
          : `Related Sources (${retrieved.length})`;
    const entries = [
      ...cited.map((paper) => ({ paper, status: 'Cited in answer' })),
      ...retrieved.map((paper) => ({
        paper,
        status: cited.length > 0 ? 'Retrieved, not cited' : 'Matched from local bundle',
      })),
    ];
    return `
      <details class="sources-details">
        <summary>${summaryLabel}</summary>
        <div class="source-mini-list">
          ${entries.map(({ paper, status }) => `
            <div class="source-mini-card">
              <strong style="font-size:11px;line-height:1.25;">${escapeHtml(paper.title)}</strong>
              <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted);">${escapeHtml(paper.journal)} (${escapeHtml(paper.year)}) · PMID:${paper.pmid}</span>
              <span style="font-size:10px;color:var(--text-secondary);">${status}</span>
              <div style="display:flex;gap:8px;align-items:center;margin-top:2px;">
                <button type="button" class="voice-chip" style="height:21px;font-size:9.5px;" data-src-hl="${paper.pmid}">Highlight 3D</button>
                <a class="lit-link" href="${escapeHtml(safeHttpUrl(paper.url))}" target="_blank" rel="noopener noreferrer">PubMed ↗</a>
              </div>
            </div>
          `).join('')}
        </div>
      </details>
    `;
  }

  function renderProvenanceFooter(stats: GenerationStats | undefined): string {
    if (!stats) return '';
    if (stats.source === 'lfm') {
      const speed = stats.tokPerSec ? ` · ${stats.tokPerSec} tok/s` : '';
      return `<div class="msg-footer"><span class="provenance-badge lfm">⚡ ${escapeHtml(stats.modelLabel)} · WebGPU${escapeHtml(speed)}</span></div>`;
    }
    return `<div class="msg-footer"><span class="provenance-badge">Instant Guide · local bundle</span></div>`;
  }

  function renderChatMessages(): void {
    const scroll = document.getElementById('chat-scroll');
    if (!scroll) return;
    scroll.innerHTML = state.messages
      .map((m) => {
        const toolsHtml = m.tools && m.tools.length > 0
          ? `<div class="tool-chips">${m.tools.map((t) => `<span class="tool-chip">⌖ ${escapeHtml(t.summary)}</span>`).join('')}</div>`
          : '';
        const thinkHtml = m.thinking
          ? `<details class="think-details"><summary>Reasoning trace</summary><div>${escapeHtml(m.thinking)}</div></details>`
          : '';
        const messageMode = m.mode ?? state.docentMode;
        const body = renderMessageText(m.content || (m.streaming ? '…' : ''), messageMode, validPmids);
        const sourcesHtml = m.role === 'assistant' && !m.streaming ? renderSourcesDetails(m.sources, m.retrievedSources) : '';
        const footerHtml = m.role === 'assistant' && !m.streaming ? renderProvenanceFooter(m.stats) : '';
        return `<div class="chat-msg ${m.role}" data-msg-id="${m.id}">${toolsHtml}<div>${body}</div>${thinkHtml}${sourcesHtml}${footerHtml}</div>`;
      })
      .join('');
    const streaming = state.messages.some((message) => message.streaming);
    scroll.setAttribute('aria-live', streaming ? 'off' : 'polite');
    scroll.setAttribute('aria-busy', String(streaming));

    scroll.querySelectorAll<HTMLButtonElement>('[data-pmid]').forEach((btn) => {
      btn.addEventListener('click', () => openCitation(btn.dataset.pmid!));
    });

    scroll.querySelectorAll<HTMLButtonElement>('[data-src-hl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const paper = literature.find((p) => p.pmid === btn.dataset.srcHl);
        if (!paper) return;
        state.hasCustomHighlight = true;
        scene.highlightResidues(paper.linkedResidues);
        state.highlightedPmids = new Set([paper.pmid]);
        renderStepper();
      });
    });
    scroll.scrollTop = scroll.scrollHeight;
  }

  function updateStreamingBubble(): void {
    const last = state.messages[state.messages.length - 1];
    if (!last) return;
    const el = document.querySelector(`[data-msg-id="${last.id}"]`);
    if (!el) { renderChatMessages(); return; }
    const toolsHtml = last.tools && last.tools.length > 0
      ? `<div class="tool-chips">${last.tools.map((t) => `<span class="tool-chip">⌖ ${escapeHtml(t.summary)}</span>`).join('')}</div>`
      : '';
    el.innerHTML = `${toolsHtml}<div>${renderMessageText(last.content || '…', last.mode ?? state.docentMode, validPmids)}</div>`;
    const scroll = document.getElementById('chat-scroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
    const hint = document.getElementById('chat-status-hint');
    if (hint && state.modelDetail) hint.textContent = state.modelDetail;
  }

  function renderMobileNav(): void {
    mobileNavEl.innerHTML = `
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'none' ? 'active' : ''}" data-sheet="none" aria-pressed="${state.mobileSheet === 'none'}"><span class="material-symbols-outlined" aria-hidden="true">view_in_ar</span><span>3D View</span></button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'docent' ? 'active' : ''}" data-sheet="docent" aria-pressed="${state.mobileSheet === 'docent'}"><span class="material-symbols-outlined" aria-hidden="true">forum</span><span>Docent</span></button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'stops' ? 'active' : ''}" data-sheet="stops" aria-pressed="${state.mobileSheet === 'stops'}"><span class="material-symbols-outlined" aria-hidden="true">route</span><span>Stops</span></button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'data' ? 'active' : ''}" data-sheet="data" aria-pressed="${state.mobileSheet === 'data'}"><span class="material-symbols-outlined" aria-hidden="true">science</span><span>Data</span></button>
    `;
    mobileNavEl.querySelectorAll<HTMLButtonElement>('[data-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.sheet as MobileSheet;
        state.mobileSheet = s;
        shellEl.setAttribute('data-mobile-sheet', s);
        if (s === 'data') {
          state.dockCollapsed = false;
          renderBottomDock();
        }
        renderMobileNav();
      });
    });
  }

  function submitPrompt(text: string): void {
    stopStory();
    if (state.modelStatus === 'ready') {
      activeVoiceStreamText = '';
      suppressedToolRounds.clear();
      voice.resetStream();
      state.messages.push({ id: `u_${Date.now()}`, role: 'user', mode: state.docentMode, content: text });
      const history = state.messages.filter((m) => m.id !== 'welcome' && !m.id.startsWith('story_')).map((m) => ({ role: m.role, content: m.content }));
      state.messages.push({ id: `a_${Date.now() + 1}`, role: 'assistant', mode: state.docentMode, content: '', streaming: true, tools: [] });
      renderChatMessages();
      lfm.sendMessage(history, state.docentMode, state.enableThinking);
      return;
    }
    runInstantGuide(text);
  }

  function runInstantGuide(prompt: string): void {
    const q = prompt.toLowerCase();
    state.messages.push({ id: `u_${Date.now()}`, role: 'user', mode: state.docentMode, content: prompt });
    const tools: ToolCallEvent[] = [];
    let reply = '';
    let sources: LiteraturePaper[] = [];

    const ixDist = (id: string, fallback = '—') => {
      const hit = structure.interactions.find((ix) => ix.id === id);
      return hit ? hit.distance.toFixed(2) : fallback;
    };
    const ixPlane = (id: string) => {
      const hit = structure.interactions.find((ix) => ix.id === id);
      if (!hit || hit.planeDistance === undefined) return '';
      return `interplanar ${hit.planeDistance.toFixed(2)} Å${hit.tiltDeg !== undefined ? `, tilt ${hit.tiltDeg.toFixed(1)}°` : ''}`;
    };

    // Match explicit residue / water mentions first so Click-to-Ask works for all 21 residues & 4 waters
    const matchedRes = structure.residues.find((r) => {
      const idRx = new RegExp(`\\b(${r.id.toLowerCase()}|${r.label.toLowerCase()})\\b`);
      return idRx.test(q);
    });
    const matchedWater = structure.waters.find((w) => q.includes(w.id.toLowerCase()));

    if ((!matchedRes && q.includes('compar')) || q.includes('galantamine') || q.includes('rivastigmine') || q.includes('ic50')) {
      state.dockTab = 'chemistry';
      state.dockCollapsed = false;
      renderBottomDock();
      const b = telemetry.bioactivity;
      const gal = telemetry.drug.comparators.find((c) => c.name === 'Galantamine');
      const riv = telemetry.drug.comparators.find((c) => c.name === 'Rivastigmine');
      sources = searchLiterature(literature, 'donepezil 4EY7 crystal structure', 'overview', 2);
      reply = `In full paginated **human ChEMBL** assays (${b.chemblVersion ?? 'ChEMBL'}): **donepezil** median **IC50 = ${b.humanAcheMedianIc50Nm ?? '—'} nM** (n=${b.sampleCountAche}; BChE ${b.humanBcheMedianIc50Nm ?? '—'} nM, n=${b.sampleCountBche}, ~${b.selectivityFoldOverBche ? Math.round(b.selectivityFoldOverBche) : '—'}× AChE-selective); **galantamine** = ${gal?.humanAcheMedianIc50Nm ?? '—'} nM (n=${gal?.humanAcheSampleCount ?? 0}); **rivastigmine** = ${riv?.humanAcheMedianIc50Nm ?? '—'} nM AChE vs ${riv?.humanBcheMedianIc50Nm ?? '—'} nM BChE (note: rivastigmine is a **time-dependent covalent carbamate** whose apparent IC50 depends on pre-incubation time, so it is best compared via kinact/Ki).`;
    } else if (q.includes('back door') || q.includes('back-door') || q.includes('side exit')) {
      goToRegion('back_door');
      tools.push({ name: 'focus_region', args: { region_id: 'back_door' }, summary: 'Flew to Back-Door Region' });
      sources = searchLiterature(literature, 'back door Trp86 snake venom', 'back_door', 2);
      reply = state.docentMode === 'explore'
        ? "Classic computer simulations of Torpedo ray AChE proposed a brief side-door exit near Trp84 (human Trp86). Later mutagenesis questioned whether it is required for fast turnover, though snake-venom AChE crystals later captured open and closed states."
        : "Gilson et al. (1994, *Torpedo californica* MD) proposed a transient back door near Trp84 (= human Trp86) oriented to repel acetate [PMID:8122110], though later mutagenesis challenged its necessity. Open/closed back-door crystal states were later visualized in snake-venom AChE [PMID:28503857].";
    } else if (q.includes('selectiv') || q.includes('bche') || q.includes('butyryl')) {
      state.dockTab = 'chemistry';
      state.dockCollapsed = false;
      renderBottomDock();
      sources = searchLiterature(literature, 'Phe295', 'acyl_pocket', 2);
      reply = `${telemetry.bioactivity.bcheSelectivityBasis} (Full human ChEMBL median AChE/BChE selectivity ≈ ${telemetry.bioactivity.selectivityFoldOverBche ? Math.round(telemetry.bioactivity.selectivityFoldOverBche) : '—'}×.)${state.docentMode === 'lab' ? ' 4EY7 structural context [PMID:23035744].' : ''}`;
    } else if (q.includes('gtex') || q.includes('tissue') || q.includes('expression') || q.includes('gene') || q.includes('isoform')) {
      state.dockTab = 'genomics';
      state.dockCollapsed = false;
      renderBottomDock();
      reply = `**${telemetry.genomics.symbol}** (${telemetry.genomics.ensemblGeneId}, ${telemetry.genomics.assembly}) encodes ${telemetry.genomics.isoforms.map((i) => i.name).join(', ')}. Open the **Genomics** tab below for GTEx ${telemetry.genomics.gtexDataset} TPMs and important bulk-RNA caveats (missing basal forebrain nuclei and erythroid precursors).`;
    } else if (q.includes('looking at') || q.includes('what is this') || q.includes('what am i')) {
      goToRegion('overview');
      tools.push({ name: 'focus_region', args: { region_id: 'overview' }, summary: 'Zoomed to 20 Å (2 nm) canyon' });
      sources = searchLiterature(literature, '4EY7 aromatic gorge', 'overview', 2);
      reply = "You're orbiting **human acetylcholinesterase** (PDB 4EY7, truncated catalytic domain), featuring a deep **20 Å (2 nm)** canyon — roughly **50,000× thinner than a human hair**. The green molecule inside is **(R)-donepezil**, which slows breakdown of acetylcholine signaling.";
    } else if (q.includes('triad') || q.includes('trio') || q.includes('rotamer')) {
      goToRegion('catalytic_triad');
      tools.push({ name: 'focus_region', args: { region_id: 'catalytic_triad' }, summary: 'Flew to Catalytic Triad (19–20 Å)' });
      sources = [
        ...searchLiterature(literature, '4EY7 donepezil Ser203', 'catalytic_triad', 1),
        ...searchLiterature(literature, 'QM/MM catalytic triad oxyanion hole', 'catalytic_triad', 1),
      ];
      reply = state.docentMode === 'explore'
        ? "At the bottom sit **Serine 203**, **Histidine 447**, and **Glutamate 334** — the enzyme's chemical scissors. Normally this relay breaks down acetylcholine many times each second; rates vary by species and assay. In this inhibited crystal, Serine 203 is rotated slightly away toward Alanine 204."
        : `In PDB 4EY7 (mature numbering = UniProt P22303 − 31 aa), **Ser203.OG** is rotated **${ixDist('tr_ser203_his447', '3.97')} Å** from **His447.NE2** in this donepezil-inhibited 2.35 Å crystal (Chain B: ${structure.metadata.ncsCheck?.chainB_ser203_his447?.toFixed(2) ?? '—'} Å), not the productive catalytic H-bond. It instead contacts **Ala204.N** (${ixDist('tr_ser203_ala204', '2.69')} Å) and **Glu202.OE1** (${ixDist('tr_ser203_glu202', '2.98')} Å), while **His447–Glu334** holds ${ixDist('tr_his447_glu334', '2.76')} Å [PMID:23035744]. Mouse QM/MM studies dissect the catalytic barrier [PMID:12197759].`;
    } else if (q.includes('without the drug') || q.includes('hide donepezil') || q.includes('hide drug') || q.includes('apo gorge') || q.includes('open canyon')) {
      state.layers = { ...state.layers, showLigand: false };
      scene.setLayers({ showLigand: false });
      renderLeftRail();
      tools.push({ name: 'set_visual_layers', args: { show_ligand: false }, summary: 'Apo canyon shown' });
      sources = searchLiterature(literature, 'atomic structure aromatic gorge', 'aromatic_gorge', 1);
      reply = 'Hidden **(R)-donepezil** so you can inspect the open 20 Å aromatic funnel leading straight down to the catalytic triad. Click **Drug** in the layers panel to bring it back.';
    } else if (q.includes('show donepezil') || q.includes('show drug') || q.includes('restore drug')) {
      state.layers = { ...state.layers, showLigand: true };
      scene.setLayers({ showLigand: true });
      renderLeftRail();
      tools.push({ name: 'set_visual_layers', args: { show_ligand: true }, summary: 'Drug shown' });
      reply = 'Restored **(R)-donepezil** inside the aromatic gorge.';
    } else if (matchedWater) {
      goToRegion('water_bridges');
      tools.push({ name: 'focus_region', args: { region_id: 'water_bridges' }, summary: `Highlighted ${matchedWater.id}` });
      sources = searchLiterature(literature, 'water bridge 4EY7 donepezil', 'water_bridges', 2);
      reply = `**${matchedWater.id}**${matchedWater.bFactor ? ` (B = ${matchedWater.bFactor.toFixed(1)} Å²)` : ''}: ${matchedWater.note}`;
    } else if (q.includes('water droplets') || q.includes('hoh931') || (q.includes('water') && q.includes('bridge'))) {
      goToRegion('water_bridges');
      tools.push({ name: 'focus_region', args: { region_id: 'water_bridges' }, summary: 'Flew to Ordered Water Bridges' });
      sources = searchLiterature(literature, 'water bridge 4EY7 donepezil', 'water_bridges', 2);
      reply = state.docentMode === 'explore'
        ? "Those blue dots are conserved water molecules acting like double-sided tape! **Water 931** links donepezil's positively charged nitrogen to Tyrosine 337 and Tyrosine 341 so the drug stays anchored."
        : `Conserved **HOH931** bridges **E20.N14+** (${ixDist('wb_n14_hoh931', '3.06')} Å) to **Tyr337.OH** (${ixDist('wb_hoh931_tyr337', '2.45')} Å) and **Tyr341.OH** (${ixDist('wb_hoh931_tyr341', '2.84')} Å); **HOH953** forms a bifurcated contact to O25 (${ixDist('wb_o25_hoh953', '2.84')} Å) and O27 (${ixDist('wb_o27_hoh953', '3.30')} Å) [PMID:23035744].`;
    } else if (q.includes('π-stack') || q.includes('pi-stack') || q.includes('stacking') || (q.includes('trp286') && q.includes('trp86'))) {
      goToRegion('overview');
      state.hasCustomHighlight = true;
      scene.highlightResidues(['TRP286', 'TRP86', 'PHE295']);
      renderStepper();
      tools.push({ name: 'highlight_residues', args: { residues: ['TRP286', 'TRP86', 'PHE295'] }, summary: 'Highlighted Trp286, Trp86, Phe295' });
      sources = searchLiterature(literature, '4EY7 PAS CAS donepezil', 'overview', 2);
      reply = `π–π stacking anchors **(R)-donepezil** at both ends: **indanone ↔ Trp286** (${ixPlane('pi_indanone_trp286')}; centroid ${ixDist('pi_indanone_trp286')} Å) and **benzyl ↔ Trp86** (${ixPlane('pi_benzyl_trp86')}; centroid ${ixDist('pi_benzyl_trp86')} Å), plus the **Phe295.N** H-bond (${ixDist('hb_phe295_o24')} Å) [PMID:23035744].`;
    } else if (matchedRes) {
      state.hasCustomHighlight = true;
      scene.highlightResidues([matchedRes.id]);
      renderStepper();
      tools.push({ name: 'highlight_residues', args: { residues: [matchedRes.id] }, summary: `Highlighted ${matchedRes.label}` });
      sources = searchLiterature(literature, matchedRes.id, undefined, 2);
      reply = `**${matchedRes.label}** (UniProt P22303: ${matchedRes.resn}${matchedRes.uniprotResi}): ${matchedRes.note}`;
    } else if (q.includes('cure') || q.includes('memory') || q.includes('alzheimer') || q.includes('why does donepezil')) {
      goToRegion('overview');
      tools.push({ name: 'focus_region', args: { region_id: 'overview' }, summary: 'Showing dual-site binding' });
      sources = searchLiterature(literature, 'CALM-AD agitation donepezil', 'overview', 2);
      reply = "Donepezil does **not** cure Alzheimer's or halt amyloid/tau neurodegeneration. It provides modest **symptomatic** cognitive relief by slowing acetylcholine breakdown; large trials like CALM-AD also found no benefit over placebo for clinically significant agitation or aggression.";
    } else {
      sources = searchLiterature(literature, prompt, undefined, 2);
      reply = sources.length > 0
        ? `I found **${sources.length}** matching paper${sources.length === 1 ? '' : 's'} in the local bundle. Open **Sources** below to review them; load an optional local model if you want a synthesized freeform answer.`
        : `I couldn't find a matching paper in the ${literature.length}-paper local bundle. Try a more specific AChE or donepezil question, or load an optional local model for open-ended questions. No citation has been invented.`;
    }

    const citationPartition = partitionCitationSources(reply, literature, sources);
    state.messages.push({
      id: `a_${Date.now() + 1}`,
      role: 'assistant',
      mode: state.docentMode,
      content: reply,
      tools,
      pmids: citationPartition.citedPmids,
      sources: citationPartition.citedSources,
      retrievedSources: citationPartition.retrievedSources,
      stats: { modelLabel: 'Instant Guide', source: 'instant' },
    });
    renderChatMessages();
    if (state.voiceEnabled) voice.speakImmediate(reply);
  }

  renderTopBar();
  renderLegend();
  renderLeftRail();
  renderStepper();
  renderBottomDock();
  renderDocentShell();
  renderMobileNav();
}

boot().catch((err) => {
  console.error('AChE Gorge Atlas boot error:', err);
  const app = document.getElementById('app');
  if (app) {
    const detail = err instanceof Error ? err.message : String(err);
    app.innerHTML = `<div class="loading-splash"><h2>Unable to start the atlas</h2><p>${escapeHtml(detail)}</p><p>Reload the page to try again.</p></div>`;
  }
});
